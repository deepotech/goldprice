import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import {
  ExchangeRateApiProvider,
  EXCHANGERATE_API_ATTRIBUTION_TEXT,
  EXCHANGERATE_API_ATTRIBUTION_URL,
} from '@/providers/exchangerate-api.provider';
import { FrankfurterFxProvider } from '@/providers/frankfurter.provider';
import { FxService, deriveFxFreshnessStatus } from '@/domain/fx/fx-service';
import {
  ARAB_MARKET_CURRENCIES,
  evaluateArabCurrencyCoverage,
} from '@/domain/fx/currency-coverage';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';
import { calculateGoldPrices } from '@/domain/pricing/engine';
import { PricingService } from '@/domain/pricing/pricing-service';
import { GoldApiComProvider } from '@/providers/gold-api-com.provider';
import { InMemoryPriceSnapshotRepository } from '@/domain/snapshot/in-memory-price-snapshot-repository';
import { InMemoryPriceHistoryRepository } from '@/domain/history/price-history-repository';
import { InMemoryAnomalyAuditRepository } from '@/domain/anomaly/in-memory-anomaly-repository';
import { InMemoryProviderHealthRepository } from '@/domain/monitoring/in-memory-provider-health-repository';
import { GET as getHealth } from '@/app/api/providers/health/route';

function makeValidOpenErApiPayload(overrides?: Record<string, unknown>) {
  const nowUnix = Math.floor(Date.now() / 1000) - 3600;
  return {
    result: 'success',
    provider: 'https://www.exchangerate-api.com',
    time_last_update_unix: nowUnix,
    time_next_update_unix: nowUnix + 86400,
    base_code: 'USD',
    rates: {
      USD: 1,
      SAR: 3.75,
      AED: 3.6725,
      QAR: 3.64,
      KWD: 0.3071,
      BHD: 0.376,
      OMR: 0.3845,
      JOD: 0.709,
      IQD: 1310,
      EGP: 49.35,
      MAD: 10.045,
      TND: 3.12,
      DZD: 133.5,
      LYD: 4.85,
      SDG: 601.5,
      LBP: 89500,
      SYP: 13000,
      YER: 250.25,
      MRU: 39.8,
      SOS: 571.0,
      DJF: 177.72,
      KMF: 465.2,
    },
    ...overrides,
  };
}

describe('PHASE 5.3.3 — Multi-Currency FX Provider Integration', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  // ─── 1. Provider Tests ──────────────────────────────────────────────────────
  describe('1. ExchangeRateApiProvider & FrankfurterFxProvider', () => {
    it('parses a valid USD-based response with timestamps, attribution, and storage gate', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => makeValidOpenErApiPayload(),
      });

      const provider = new ExchangeRateApiProvider({ fetchFn: mockFetch as any });
      const res = await provider.fetchUsdRates();

      expect(res.success).toBe(true);
      expect(res.data?.baseCurrency).toBe('USD');
      expect(res.data?.rates.SAR).toBe(3.75);
      expect(res.data?.rates.MAD).toBe(10.045);
      expect(res.data?.allowsPermanentStorage).toBe(false);
      expect(res.data?.attribution.required).toBe(true);
      expect(res.data?.attribution.text).toBe(EXCHANGERATE_API_ATTRIBUTION_TEXT);
      expect(res.data?.attribution.url).toBe(EXCHANGERATE_API_ATTRIBUTION_URL);
      expect(res.data?.sourceTimestamp).toBeTruthy();
      expect(res.data?.nextUpdateTimestamp).toBeTruthy();
    });

    it('rejects non-USD base currency', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => makeValidOpenErApiPayload({ base_code: 'EUR' }),
      });

      const provider = new ExchangeRateApiProvider({ fetchFn: mockFetch as any });
      const res = await provider.fetchUsdRates();

      expect(res.success).toBe(false);
      expect(res.errorCode).toBe('INVALID_RESPONSE');
      expect(res.error).toContain('USD');
    });

    it('rejects zero, negative, NaN, and Infinite rates via Zod validation', async () => {
      for (const badRate of [0, -3.75, Number.NaN, Number.POSITIVE_INFINITY]) {
        const mockFetch = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () =>
            makeValidOpenErApiPayload({
              rates: { SAR: badRate },
            }),
        });

        const provider = new ExchangeRateApiProvider({ fetchFn: mockFetch as any });
        const res = await provider.fetchUsdRates();

        expect(res.success).toBe(false);
        expect(res.errorCode).toBe('SCHEMA_ERROR');
      }
    });

    it('catches malformed JSON as SCHEMA_ERROR', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token < in JSON');
        },
      });

      const provider = new ExchangeRateApiProvider({ fetchFn: mockFetch as any });
      const res = await provider.fetchUsdRates();

      expect(res.success).toBe(false);
      expect(res.errorCode).toBe('SCHEMA_ERROR');
    });

    it('handles HTTP 4xx (400, 403, 404, 429) without retrying', async () => {
      for (const status of [400, 403, 404, 429]) {
        const mockFetch = vi.fn().mockResolvedValue({
          ok: false,
          status,
        });

        const provider = new ExchangeRateApiProvider({ fetchFn: mockFetch as any });
        const res = await provider.fetchUsdRates({ retries: 2 });

        expect(res.success).toBe(false);
        expect(mockFetch).toHaveBeenCalledTimes(1);
        if (status === 429) {
          expect(res.errorCode).toBe('RATE_LIMITED');
        } else if (status === 403) {
          expect(res.errorCode).toBe('AUTH_FAILED');
        } else {
          expect(res.errorCode).toBe('UNAVAILABLE');
        }
      }
    });

    it('retries transient HTTP 5xx and fails cleanly after exhausting retries', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
      });

      const provider = new ExchangeRateApiProvider({ fetchFn: mockFetch as any });
      const res = await provider.fetchUsdRates({ retries: 1, retryDelayMs: 1 });

      expect(res.success).toBe(false);
      expect(res.errorCode).toBe('UNAVAILABLE');
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('handles request timeout cleanly via AbortController', async () => {
      const mockFetch = vi.fn().mockImplementation(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('The operation was aborted');
              err.name = 'AbortError';
              reject(err);
            });
          })
      );

      const provider = new ExchangeRateApiProvider({
        timeoutMs: 20,
        fetchFn: mockFetch as any,
      });
      const res = await provider.fetchUsdRates({ timeoutMs: 20, retries: 0 });

      expect(res.success).toBe(false);
      expect(res.errorCode).toBe('TIMEOUT');
    });

    it('handles network failure cleanly', async () => {
      const mockFetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
      const provider = new ExchangeRateApiProvider({ fetchFn: mockFetch as any });
      const res = await provider.fetchUsdRates({ retries: 0 });

      expect(res.success).toBe(false);
      expect(res.errorCode).toBe('NETWORK_ERROR');
    });

    it('rejects missing or invalid/future timestamps', async () => {
      const futureUnix = Math.floor(Date.now() / 1000) + 600;
      const missingFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => {
          const p = makeValidOpenErApiPayload();
          delete (p as any).time_last_update_unix;
          return p;
        },
      });
      const futureFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => makeValidOpenErApiPayload({ time_last_update_unix: futureUnix }),
      });

      const p1 = new ExchangeRateApiProvider({ fetchFn: missingFetch as any });
      const r1 = await p1.fetchUsdRates();
      expect(r1.success).toBe(false);
      expect(r1.errorCode).toBe('SCHEMA_ERROR');

      const p2 = new ExchangeRateApiProvider({ fetchFn: futureFetch as any });
      const r2 = await p2.fetchUsdRates();
      expect(r2.success).toBe(false);
      expect(r2.errorCode).toBe('INVALID_RESPONSE');
    });

    it('keeps FrankfurterFxProvider disabled by default due to unverified central-bank data licensing', async () => {
      const frankfurter = new FrankfurterFxProvider();
      expect(frankfurter.isConfigured).toBe(false);
      expect(frankfurter.allowsPermanentStorage).toBe(false);
      expect(frankfurter.licensingStatus).toBe('UNVERIFIED_DISABLED');

      const res = await frankfurter.fetchUsdRates();
      expect(res.success).toBe(false);
      expect(res.errorCode).toBe('NOT_CONFIGURED');
    });

    it('evaluates Arab currency coverage explicitly and marks missing currencies unsupported', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () =>
          makeValidOpenErApiPayload({
            rates: { SAR: 3.75, MAD: 10.045, EGP: 49.35 },
          }),
      });

      const provider = new ExchangeRateApiProvider({ fetchFn: mockFetch as any });
      const res = await provider.fetchUsdRates();
      expect(res.success).toBe(true);

      const coverage = evaluateArabCurrencyCoverage(res.data!);
      expect(coverage.length).toBe(ARAB_MARKET_CURRENCIES.length);
      expect(coverage.find((c) => c.code === 'SAR')?.usableForConversion).toBe(true);
      expect(coverage.find((c) => c.code === 'MAD')?.usableForConversion).toBe(true);
      expect(coverage.find((c) => c.code === 'SYP')?.usableForConversion).toBe(false);
      expect(coverage.find((c) => c.code === 'SYP')?.providerAvailable).toBe(false);
    });
  });

  // ─── 2. Pricing Conversion Tests ────────────────────────────────────────────
  describe('2. Multi-Currency Pricing Engine Calculations', () => {
    const baseInput = {
      spotPriceUSD: 2800.0,
      spotPriceCurrency: 'USD' as const,
      sourceProvider: 'gold-api.com',
      sourceTimestamp: '2026-11-26T08:00:00.000Z',
      retrievalTimestamp: '2026-11-26T08:00:01.000Z',
      dataStatus: 'LIVE' as const,
      isSimulated: false,
    };

    it('calculates USD, SAR, AED, MAD, EGP, IQD accurately for 24K, 22K, 21K, 18K', () => {
      const cases = [
        { currency: 'USD', rate: 1, decimals: 2 },
        { currency: 'SAR', rate: 3.75, decimals: 2 },
        { currency: 'AED', rate: 3.6725, decimals: 2 },
        { currency: 'MAD', rate: 10.045, decimals: 2 },
        { currency: 'EGP', rate: 49.35, decimals: 2 },
        { currency: 'IQD', rate: 1310, decimals: 2 },
      ];

      for (const c of cases) {
        const out = calculateGoldPrices({
          ...baseInput,
          usdToSarRate: c.rate,
          targetCurrency: c.currency,
          displayDecimals: c.decimals,
        });

        expect(out.currency).toBe(c.currency);
        const expected24kRaw = (2800 * c.rate) / 31.1034768;
        expect(out.carats[24].displayPricePerGram).toBeCloseTo(expected24kRaw, c.decimals);
        expect(out.carats[22].displayPricePerGram).toBeCloseTo(expected24kRaw * (22 / 24), c.decimals);
        expect(out.carats[21].displayPricePerGram).toBeCloseTo(expected24kRaw * (21 / 24), c.decimals);
        expect(out.carats[18].displayPricePerGram).toBeCloseTo(expected24kRaw * (18 / 24), c.decimals);
      }
    });

    it('respects 3-decimal display precision for currencies like KWD', () => {
      const out = calculateGoldPrices({
        ...baseInput,
        usdToSarRate: 0.3071,
        targetCurrency: 'KWD',
        displayDecimals: 3,
      });

      expect(out.currency).toBe('KWD');
      expect(out.carats[24].displayPriceFormatted.split('.')[1]?.length).toBe(3);
    });

    it('performs no conversion and throws PRICE_DATA_UNAVAILABLE when FX rate is unavailable', async () => {
      process.env.GOLD_API_COM_API_KEY = 'test-secret-key';
      const goldFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          symbol: 'XAU',
          currency: 'USD',
          price: 2800,
          updatedAt: new Date().toISOString(),
        }),
      });
      const fxFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
      });

      const cache = new InMemoryCacheAdapter();
      const fxService = new FxService({
        provider: new ExchangeRateApiProvider({ fetchFn: fxFetch as any }),
        cacheAdapter: cache,
      });

      const service = new PricingService({
        primaryProvider: new GoldApiComProvider({ fetchFn: goldFetch as any }),
        cacheAdapter: cache,
        snapshotRepository: new InMemoryPriceSnapshotRepository(),
        historyRepository: new InMemoryPriceHistoryRepository(),
        anomalyRepository: new InMemoryAnomalyAuditRepository(),
        providerHealthRepository: new InMemoryProviderHealthRepository(),
        fxService,
      });

      await expect(service.getCurrentPrices({ countryCode: 'MA' })).rejects.toThrow(
        /PRICE_DATA_UNAVAILABLE/
      );
    });
  });

  // ─── 3. Cache, Freshness & Concurrency Tests ────────────────────────────────
  describe('3. FX Cache, Freshness, Stale Fallback & Single-Flight Coalescing', () => {
    it('serves cache hits without calling upstream provider again (no per-visitor requests)', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => makeValidOpenErApiPayload(),
      });
      const cache = new InMemoryCacheAdapter();
      const fxService = new FxService({
        provider: new ExchangeRateApiProvider({ fetchFn: mockFetch as any }),
        cacheAdapter: cache,
      });

      const r1 = await fxService.getRate('SAR');
      const r2 = await fxService.getRate('MAD');
      const r3 = await fxService.getRate('EGP');

      expect(r1.success && r1.cached).toBe(false);
      expect(r2.success && r2.cached).toBe(true);
      expect(r3.success && r3.cached).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('coalesces concurrent cache misses into a single upstream provider request', async () => {
      let resolveFetch!: (val: unknown) => void;
      const mockFetch = vi.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveFetch = resolve;
          })
      );

      const cache = new InMemoryCacheAdapter();
      const fxService = new FxService({
        provider: new ExchangeRateApiProvider({ fetchFn: mockFetch as any }),
        cacheAdapter: cache,
      });

      const promises = Array.from({ length: 10 }, () => fxService.getRate('MAD'));
      await new Promise((r) => setTimeout(r, 10));
      resolveFetch({
        ok: true,
        status: 200,
        json: async () => makeValidOpenErApiPayload(),
      });

      const results = await Promise.all(promises);
      expect(results.every((r) => r.success && r.rate === 10.045)).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('never labels daily FX data as LIVE and detects STALE data (> 26h)', () => {
      const fresh = deriveFxFreshnessStatus({
        baseCurrency: 'USD',
        rates: { SAR: 3.75 },
        providerName: 'ExchangeRate-API (Open Access)',
        sourceTimestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        retrievalTimestamp: new Date().toISOString(),
        allowsPermanentStorage: false,
        licensingStatus: 'COMMERCIAL_WITH_ATTRIBUTION_NO_PERMANENT_STORAGE',
        attribution: { required: true },
      });
      expect(fresh.status).toBe('DELAYED');
      expect(fresh.isStale).toBe(false);

      const stale = deriveFxFreshnessStatus({
        baseCurrency: 'USD',
        rates: { SAR: 3.75 },
        providerName: 'ExchangeRate-API (Open Access)',
        sourceTimestamp: new Date(Date.now() - 30 * 3600 * 1000).toISOString(),
        retrievalTimestamp: new Date().toISOString(),
        allowsPermanentStorage: false,
        licensingStatus: 'COMMERCIAL_WITH_ATTRIBUTION_NO_PERMANENT_STORAGE',
        attribution: { required: true },
      });
      expect(stale.status).toBe('STALE');
      expect(stale.isStale).toBe(true);
    });

    it('serves stale cached FX rate with PROVIDER_ERROR when upstream fails and never overwrites cache with invalid response', async () => {
      let shouldFail = false;
      const mockFetch = vi.fn().mockImplementation(async () => {
        if (shouldFail) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ result: 'error', 'error-type': 'invalid-data' }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => makeValidOpenErApiPayload(),
        };
      });

      const cache = new InMemoryCacheAdapter();
      const fxService = new FxService({
        provider: new ExchangeRateApiProvider({ fetchFn: mockFetch as any }),
        cacheAdapter: cache,
        cacheTtlSeconds: 60,
      });

      const initial = await fxService.getRate('MAD');
      expect(initial.success).toBe(true);
      expect(initial.rate).toBe(10.045);

      // Force refresh with invalid upstream response
      shouldFail = true;
      const fallback = await fxService.getRate('MAD', { bypassCache: true });
      expect(fallback.success).toBe(true);
      expect(fallback.rate).toBe(10.045);
      expect(fallback.freshnessStatus).toBe('PROVIDER_ERROR');
      expect(fallback.isStale).toBe(true);
    });

    it('handles unsupported currency explicitly without substituting another currency', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => makeValidOpenErApiPayload(),
      });

      const fxService = new FxService({
        provider: new ExchangeRateApiProvider({ fetchFn: mockFetch as any }),
        cacheAdapter: new InMemoryCacheAdapter(),
      });

      const res = await fxService.getRate('XYZ');
      expect(res.success).toBe(false);
      expect(res.errorCode).toBe('UNSUPPORTED_CURRENCY');
      expect(res.freshnessStatus).toBe('UNAVAILABLE');
      expect(res.rate).toBeUndefined();
    });
  });

  // ─── 4. Security, Storage Gate & Attribution Tests ──────────────────────────
  describe('4. Security, Licensing Gate & Attribution Verification', () => {
    it('contains zero NEXT_PUBLIC_* FX credentials in src/', () => {
      const srcDir = path.join(process.cwd(), 'src');
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else if (entry.isFile()) files.push(full);
        }
      };
      walk(srcDir);

      for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        expect(content).not.toMatch(/NEXT_PUBLIC_.*(FX|EXCHANGE|GOLD|API_KEY)/);
      }
    });

    it('exposes fxProviders health without leaking secrets', async () => {
      const req = new NextRequest('http://localhost:3000/api/providers/health');
      const res = await getHealth(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(Array.isArray(json.fxProviders)).toBe(true);
      expect(json.fxProviders.length).toBe(2);
      expect(json.fxProviders.map((p: any) => p.providerName)).toContain(
        'ExchangeRate-API (Open Access)'
      );

      const serialized = JSON.stringify(json);
      expect(serialized).not.toContain('GOLD_API_COM_API_KEY');
      expect(serialized).not.toContain('x-api-key');
    });

    it('blocks permanent PostgreSQL persistence when FX provider disallows permanent storage', async () => {
      process.env.GOLD_API_COM_API_KEY = 'dummy-key-for-test';
      const goldFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          symbol: 'XAU',
          currency: 'USD',
          price: 2800,
          updatedAt: new Date().toISOString(),
        }),
      });
      const fxFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => makeValidOpenErApiPayload(),
      });

      const cache = new InMemoryCacheAdapter();
      const snapshotRepo = new InMemoryPriceSnapshotRepository();
      const historyRepo = new InMemoryPriceHistoryRepository();
      const saveSnapshotSpy = vi.spyOn(snapshotRepo, 'saveSnapshot');
      const saveHistorySpy = vi.spyOn(historyRepo, 'saveRecord');

      const service = new PricingService({
        primaryProvider: new GoldApiComProvider({ fetchFn: goldFetch as any }),
        cacheAdapter: cache,
        snapshotRepository: snapshotRepo,
        historyRepository: historyRepo,
        anomalyRepository: new InMemoryAnomalyAuditRepository(),
        providerHealthRepository: new InMemoryProviderHealthRepository(),
        fxService: new FxService({
          provider: new ExchangeRateApiProvider({ fetchFn: fxFetch as any }),
          cacheAdapter: cache,
        }),
      });

      const result = await service.getCurrentPrices({ countryCode: 'MA' });
      expect(result.prices.currency).toBe('MAD');
      expect(result.prices.sourceMetadata.fxMetadata?.fxAllowsPermanentStorage).toBe(false);
      expect(saveSnapshotSpy).not.toHaveBeenCalled();
      expect(saveHistorySpy).not.toHaveBeenCalled();
    });

    it('includes mandatory ExchangeRate-API attribution in Footer and Saudi page', () => {
      const footerPath = path.join(process.cwd(), 'src', 'components', 'layout', 'Footer.tsx');
      const saPagePath = path.join(process.cwd(), 'src', 'app', 'sa', 'page.tsx');

      const footerContent = fs.readFileSync(footerPath, 'utf8');
      const saPageContent = fs.readFileSync(saPagePath, 'utf8');

      for (const content of [footerContent, saPageContent]) {
        expect(content).toContain('https://www.exchangerate-api.com');
        expect(content).toContain('Rates By Exchange Rate API');
      }
    });
  });
});
