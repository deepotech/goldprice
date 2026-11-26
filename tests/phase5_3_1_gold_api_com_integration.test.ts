import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GoldApiComProvider, redactProviderSecret } from '@/providers/gold-api-com.provider';
import { ExchangeRateApiProvider } from '@/providers/exchangerate-api.provider';
import { FxService } from '@/domain/fx/fx-service';
import { PricingService } from '@/domain/pricing/pricing-service';
import { LivePriceIngestionService } from '@/domain/ingestion/live-price-ingestion.service';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';
import { InMemoryPriceSnapshotRepository } from '@/domain/snapshot/in-memory-price-snapshot-repository';
import { InMemoryPriceHistoryRepository } from '@/domain/history/price-history-repository';
import { InMemoryIngestionBatchRepository } from '@/domain/ingestion/in-memory-ingestion-batch-repository';
import { InMemoryAnomalyAuditRepository } from '@/domain/anomaly/in-memory-anomaly-repository';
import { InMemoryProviderHealthRepository } from '@/domain/monitoring/in-memory-provider-health-repository';
import { validateCandidateTick } from '@/domain/validation/data-validator';
import { deriveDataFreshnessStatus } from '@/domain/status/data-status-manager';

describe('PHASE 5.3.1 — gold-api.com Primary Provider Integration (Mocked HTTP)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.GOLD_API_COM_API_KEY;
    delete process.env.GOLD_API_COM_KEY;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('1. parses valid gold-api.com XAU/USD response and sends x-api-key header', async () => {
    process.env.GOLD_API_COM_API_KEY = 'mock_gold_api_com_key';
    const recentIso = new Date(Date.now() - 15_000).toISOString();

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        name: 'Gold',
        price: 2745.125,
        symbol: 'XAU',
        currency: 'USD',
        currencySymbol: '$',
        exchangeRate: 1,
        updatedAt: recentIso,
      }),
    });

    const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });
    expect(provider.isConfigured).toBe(true);
    expect(provider.allowsPermanentStorage).toBe(false);

    const result = await provider.fetchSpotPriceUSD();

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.gold-api.com/price/XAU',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          'x-api-key': 'mock_gold_api_com_key',
        }),
      })
    );
    expect(result.success).toBe(true);
    expect(result.providerName).toBe('gold-api.com');
    expect(result.spotPriceUSD).toBe(2745.125);
    expect(result.sourceTimestamp).toBe(recentIso);
    expect(result.statusCode).toBe(200);
  });

  it('2. returns NOT_CONFIGURED when API key is missing and makes zero HTTP calls', async () => {
    const mockFetch = vi.fn();
    const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });

    expect(provider.isConfigured).toBe(false);
    const result = await provider.fetchSpotPriceUSD();

    expect(mockFetch).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
    expect(result.errorCode).toBe('NOT_CONFIGURED');
    expect(result.error).toContain('GOLD_API_COM_API_KEY');
  });

  it('3. handles invalid API key (HTTP 401 and 403) with 0 retries and no secret leak', async () => {
    process.env.GOLD_API_COM_API_KEY = 'super_secret_invalid_key_999';

    for (const status of [401, 403]) {
      const mockFetch = vi.fn().mockResolvedValue({ ok: false, status });
      const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD({ retries: 2 });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('AUTH_FAILED');
      expect(result.statusCode).toBe(status);
      expect(result.error).not.toContain('super_secret_invalid_key_999');
    }
  });

  it('4. handles HTTP 4xx (400, 404, 429) without retrying', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';

    const mock429 = vi.fn().mockResolvedValue({ ok: false, status: 429 });
    const p429 = new GoldApiComProvider({ fetchFn: mock429 as any });
    const r429 = await p429.fetchSpotPriceUSD({ retries: 2 });
    expect(mock429).toHaveBeenCalledTimes(1);
    expect(r429.errorCode).toBe('RATE_LIMITED');

    const mock400 = vi.fn().mockResolvedValue({ ok: false, status: 400 });
    const p400 = new GoldApiComProvider({ fetchFn: mock400 as any });
    const r400 = await p400.fetchSpotPriceUSD({ retries: 2 });
    expect(mock400).toHaveBeenCalledTimes(1);
    expect(r400.errorCode).toBe('UNAVAILABLE');
    expect(r400.statusCode).toBe(400);
  });

  it('5. retries transient HTTP 5xx and succeeds on recovery, or fails after exhausting retries', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';
    const recentIso = new Date().toISOString();

    const mockRecover = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          symbol: 'XAU',
          currency: 'USD',
          price: 2700,
          updatedAt: recentIso,
        }),
      });

    const pRecover = new GoldApiComProvider({ fetchFn: mockRecover as any });
    const rRecover = await pRecover.fetchSpotPriceUSD({ retries: 1, retryDelayMs: 5 });
    expect(mockRecover).toHaveBeenCalledTimes(2);
    expect(rRecover.success).toBe(true);
    expect(rRecover.spotPriceUSD).toBe(2700);

    const mockFail = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    const pFail = new GoldApiComProvider({ fetchFn: mockFail as any });
    const rFail = await pFail.fetchSpotPriceUSD({ retries: 1, retryDelayMs: 5 });
    expect(mockFail).toHaveBeenCalledTimes(2);
    expect(rFail.success).toBe(false);
    expect(rFail.errorCode).toBe('UNAVAILABLE');
  });

  it('6. handles request timeout cleanly via AbortController', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';

    const mockFetch = vi.fn().mockImplementation((_url, init) => {
      return new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });

    const provider = new GoldApiComProvider({ timeoutMs: 25, fetchFn: mockFetch as any });
    const result = await provider.fetchSpotPriceUSD({ timeoutMs: 25, retries: 2 });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(result.success).toBe(false);
    expect(result.errorCode).toBe('TIMEOUT');
  });

  it('7. catches malformed JSON payloads as SCHEMA_ERROR', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    });

    const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });
    const result = await provider.fetchSpotPriceUSD();

    expect(result.success).toBe(false);
    expect(result.errorCode).toBe('SCHEMA_ERROR');
  });

  it('8. rejects missing, negative, zero, or non-finite prices', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';
    const recentIso = new Date().toISOString();

    for (const badPrice of [undefined, 0, -150, Number.NaN, Number.POSITIVE_INFINITY]) {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          symbol: 'XAU',
          currency: 'USD',
          price: badPrice,
          updatedAt: recentIso,
        }),
      });
      const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();
      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('SCHEMA_ERROR');
    }
  });

  it('9. rejects invalid or future updatedAt timestamps', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';

    const futureIso = new Date(Date.now() + 300_000).toISOString();
    for (const badTs of ['not-a-timestamp', futureIso]) {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          symbol: 'XAU',
          currency: 'USD',
          price: 2700,
          updatedAt: badTs,
        }),
      });
      const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();
      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('INVALID_RESPONSE');
    }
  });

  it('10. enforces freshness status classification and rejects stale data (>1800s)', () => {
    const now = new Date();
    const liveIso = new Date(now.getTime() - 30_000).toISOString();
    const delayedIso = new Date(now.getTime() - 600_000).toISOString();
    const staleIso = new Date(now.getTime() - 3600_000).toISOString();

    expect(
      deriveDataFreshnessStatus({
        isSimulated: false,
        hasProviderError: false,
        hasValidData: true,
        sourceTimestamp: liveIso,
        referenceTime: now,
      })
    ).toBe('LIVE');

    expect(
      deriveDataFreshnessStatus({
        isSimulated: false,
        hasProviderError: false,
        hasValidData: true,
        sourceTimestamp: delayedIso,
        referenceTime: now,
      })
    ).toBe('DELAYED');

    expect(
      deriveDataFreshnessStatus({
        isSimulated: false,
        hasProviderError: false,
        hasValidData: true,
        sourceTimestamp: staleIso,
        referenceTime: now,
      })
    ).toBe('STALE');

    const validation = validateCandidateTick({
      spotPriceUSD: 2700,
      currency: 'USD',
      sourceTimestamp: staleIso,
      retrievalTimestamp: now.toISOString(),
      usdToSarRate: 3.75,
      providerName: 'gold-api.com',
    });
    expect(validation.isValid).toBe(false);
    expect(validation.code).toBe('STALE_DATA');
  });

  it('11. normalizes decimal precision safely (roundHalfUp to 8 decimals)', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';
    const recentIso = new Date().toISOString();

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        symbol: 'XAU',
        currency: 'USD',
        price: 2712.345678916,
        updatedAt: recentIso,
      }),
    });

    const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });
    const result = await provider.fetchSpotPriceUSD();
    expect(result.success).toBe(true);
    expect(result.spotPriceUSD).toBe(2712.34567892);
  });

  it('12. enforces XAU symbol and USD currency normalization', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';
    const recentIso = new Date().toISOString();

    const badCurrencyFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        symbol: 'XAU',
        currency: 'EUR',
        price: 2500,
        updatedAt: recentIso,
      }),
    });
    const p1 = new GoldApiComProvider({ fetchFn: badCurrencyFetch as any });
    const r1 = await p1.fetchSpotPriceUSD();
    expect(r1.success).toBe(false);
    expect(r1.errorCode).toBe('INVALID_RESPONSE');

    const badSymbolFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        symbol: 'XAG',
        currency: 'USD',
        price: 30,
        updatedAt: recentIso,
      }),
    });
    const p2 = new GoldApiComProvider({ fetchFn: badSymbolFetch as any });
    const r2 = await p2.fetchSpotPriceUSD();
    expect(r2.success).toBe(false);
    expect(r2.errorCode).toBe('INVALID_RESPONSE');
  });

  it('13. redacts secrets from error messages and logs', async () => {
    const secret = 'secret_key_abc_12345';
    const redacted = redactProviderSecret(
      `Request failed with x-api-key: ${secret} and key=${secret}`,
      secret
    );
    expect(redacted).not.toContain(secret);
    expect(redacted).toContain('[REDACTED]');

    process.env.GOLD_API_COM_API_KEY = secret;
    const mockFetch = vi.fn().mockRejectedValue(new Error(`Network error using ${secret}`));
    const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });
    const result = await provider.fetchSpotPriceUSD({ retries: 0 });
    expect(result.error).not.toContain(secret);
    expect(result.error).toContain('[REDACTED]');
  });

  it('14. tracks provider failure and recovery in checkHealth()', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';
    const recentIso = new Date().toISOString();

    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          symbol: 'XAU',
          currency: 'USD',
          price: 2700,
          updatedAt: recentIso,
        }),
      });

    const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });

    await provider.fetchSpotPriceUSD({ retries: 0 });
    expect((await provider.checkHealth()).healthState).toBe('DEGRADED');

    await provider.fetchSpotPriceUSD({ retries: 0 });
    await provider.fetchSpotPriceUSD({ retries: 0 });
    const unhealthy = await provider.checkHealth();
    expect(unhealthy.healthState).toBe('UNAVAILABLE');
    expect(unhealthy.isAvailable).toBe(false);

    await provider.fetchSpotPriceUSD({ retries: 0 });
    const recovered = await provider.checkHealth();
    expect(recovered.healthState).toBe('HEALTHY');
    expect(recovered.isAvailable).toBe(true);
    expect(recovered.consecutiveFailures).toBe(0);
  });

  it('15. enforces Historical Storage Licensing Gate (allows operational cache, blocks permanent DB persistence)', async () => {
    process.env.GOLD_API_COM_API_KEY = 'test_key';
    const recentIso = new Date(Date.now() - 10_000).toISOString();

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        symbol: 'XAU',
        currency: 'USD',
        price: 2720,
        updatedAt: recentIso,
      }),
    });

    const provider = new GoldApiComProvider({ fetchFn: mockFetch as any });
    const cache = new InMemoryCacheAdapter();
    const snapshotRepo = new InMemoryPriceSnapshotRepository();
    const historyRepo = new InMemoryPriceHistoryRepository();
    const batchRepo = new InMemoryIngestionBatchRepository();
    const anomalyRepo = new InMemoryAnomalyAuditRepository();
    const healthRepo = new InMemoryProviderHealthRepository();

    const saveSnapshotSpy = vi.spyOn(snapshotRepo, 'saveSnapshot');
    const saveHistorySpy = vi.spyOn(historyRepo, 'saveRecord');

    const mockFxFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        result: 'success',
        base_code: 'USD',
        time_last_update_unix: Math.floor(Date.now() / 1000) - 60,
        rates: { SAR: 3.75 },
      }),
    });
    const fxService = new FxService({
      provider: new ExchangeRateApiProvider({ fetchFn: mockFxFetch as any }),
      cacheAdapter: cache,
    });

    const pricingService = new PricingService({
      primaryProvider: provider,
      cacheAdapter: cache,
      snapshotRepository: snapshotRepo,
      historyRepository: historyRepo,
      anomalyRepository: anomalyRepo,
      providerHealthRepository: healthRepo,
      fxService,
    });

    const priceRes = await pricingService.getCurrentPrices({ countryCode: 'SA' });
    expect(priceRes.provider).toBe('gold-api.com');
    expect(priceRes.prices.pricePerTroyOunceUSD).toBe(2720);
    expect(saveSnapshotSpy).not.toHaveBeenCalled();
    expect(saveHistorySpy).not.toHaveBeenCalled();

    const ingestionService = new LivePriceIngestionService({
      primaryProvider: provider,
      cacheAdapter: cache,
      snapshotRepository: snapshotRepo,
      historyRepository: historyRepo,
      batchRepository: batchRepo,
      anomalyRepository: anomalyRepo,
      providerHealthRepository: healthRepo,
    });

    const ingestRes = await ingestionService.ingestPrices({ countryCode: 'SA' });
    expect(ingestRes.success).toBe(true);
    expect(ingestRes.acceptedProvider).toBe('gold-api.com');
    expect(ingestRes.recordCount).toBe(0);
    expect(saveSnapshotSpy).not.toHaveBeenCalled();
    expect(saveHistorySpy).not.toHaveBeenCalled();
  });
});
