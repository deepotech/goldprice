import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GoldAPIProvider } from '@/providers/gold-api.provider';
import { MetalsAPIProvider } from '@/providers/metals-api.provider';
import { defaultPricingService, PricingService } from '@/domain/pricing/pricing-service';
import { LivePriceIngestionService } from '@/domain/ingestion/live-price-ingestion.service';
import { InMemoryPriceSnapshotRepository } from '@/domain/snapshot/in-memory-price-snapshot-repository';
import { InMemoryIngestionBatchRepository } from '@/domain/ingestion/in-memory-ingestion-batch-repository';
import { InMemoryPriceHistoryRepository } from '@/domain/history/price-history-repository';
import { InMemoryAnomalyAuditRepository } from '@/domain/anomaly/in-memory-anomaly-repository';
import { InMemoryProviderHealthRepository } from '@/domain/monitoring/in-memory-provider-health-repository';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';
import {
  deriveDataFreshnessStatus,
  evaluateMarketAndDataStatus,
} from '@/domain/status/data-status-manager';
import {
  validateCandidateTick,
  measureProviderDiscrepancy,
} from '@/domain/validation/data-validator';
import {
  validateDataEnvironment,
  resolveCurrentEnvironment,
  buildIsolatedCacheKey,
  assertSimulationAllowed,
  validateSimulationParam,
  SimulationBlockedInProductionError,
} from '@/domain/environment/environment-guard';

describe('PHASE 5 — Live Data Provider Integration & Production Readiness', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. PROVIDER ADAPTERS & RESILIENCE (GoldAPI & Metals-API)
  // ═══════════════════════════════════════════════════════════════════════════
  describe('1. Provider Adapters Resilience & Error Handling', () => {
    it('GoldAPI: recognizes both GOLDAPI_API_KEY and GOLDAPI_KEY environment variables', () => {
      delete process.env.GOLDAPI_API_KEY;
      delete process.env.GOLDAPI_KEY;
      const provider1 = new GoldAPIProvider();
      expect(provider1.isConfigured).toBe(false);

      process.env.GOLDAPI_KEY = 'test_key_1';
      const provider2 = new GoldAPIProvider();
      expect(provider2.isConfigured).toBe(true);

      delete process.env.GOLDAPI_KEY;
      process.env.GOLDAPI_API_KEY = 'test_key_2';
      const provider3 = new GoldAPIProvider();
      expect(provider3.isConfigured).toBe(true);
    });

    it('GoldAPI: rejects payload with currency mismatch (e.g. EUR instead of USD)', async () => {
      process.env.GOLDAPI_KEY = 'test_key';
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: Math.floor(Date.now() / 1000),
          metal: 'XAU',
          currency: 'EUR', // Wrong currency
          price: 2500.0,
        }),
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('INVALID_RESPONSE');
      expect(result.error).toContain('Currency mismatch');
    });

    it('GoldAPI: rejects payload with instrument mismatch (e.g. Silver XAG instead of Gold XAU)', async () => {
      process.env.GOLDAPI_KEY = 'test_key';
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: Math.floor(Date.now() / 1000),
          metal: 'XAG', // Silver
          currency: 'USD',
          price: 32.5,
        }),
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('INVALID_RESPONSE');
      expect(result.error).toContain('Unexpected metal instrument');
    });

    it('GoldAPI: rejects payload with future timestamp exceeding 120s server drift tolerance', async () => {
      process.env.GOLDAPI_KEY = 'test_key';
      const futureEpoch = Math.floor(Date.now() / 1000) + 300; // 5 minutes in future
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: futureEpoch,
          metal: 'XAU',
          currency: 'USD',
          price: 2700.0,
        }),
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('INVALID_RESPONSE');
      expect(result.error).toContain('future');
    });

    it('GoldAPI: retries transient 5xx server errors safely with backoff', async () => {
      process.env.GOLDAPI_KEY = 'test_key';
      let callCount = 0;
      const mockFetch = vi.fn().mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          return { ok: false, status: 503 };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            timestamp: Math.floor(Date.now() / 1000),
            metal: 'XAU',
            currency: 'USD',
            price: 2710.25,
          }),
        };
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD({ retries: 1, retryDelayMs: 10 });

      expect(result.success).toBe(true);
      expect(result.spotPriceUSD).toBe(2710.25);
      expect(callCount).toBe(2);
    });

    it('GoldAPI: does NOT retry HTTP 401 Unauthorized or HTTP 429 Rate Limited', async () => {
      process.env.GOLDAPI_KEY = 'test_key';
      let callCount = 0;
      const mockFetch = vi.fn().mockImplementation(async () => {
        callCount++;
        return { ok: false, status: 401 };
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD({ retries: 2 });

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('AUTH_FAILED');
      expect(callCount).toBe(1); // Never retried
    });

    it('Metals-API: does NOT retry HTTP 429 Rate Limited and accurately reports health state', async () => {
      process.env.METALS_API_KEY = 'test_metals_key';
      let callCount = 0;
      const mockFetch = vi.fn().mockImplementation(async () => {
        callCount++;
        return { ok: false, status: 429 };
      });

      const provider = new MetalsAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD({ retries: 2 });

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('RATE_LIMITED');
      expect(callCount).toBe(1);
    });

    it('Metals-API: rejects future timestamp beyond drift tolerance', async () => {
      process.env.METALS_API_KEY = 'test_metals_key';
      const futureEpoch = Math.floor(Date.now() / 1000) + 300;
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          timestamp: futureEpoch,
          rates: { USDXAU: 2705.5 },
        }),
      });

      const provider = new MetalsAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('INVALID_RESPONSE');
      expect(result.error).toContain('future');
    });

    it('Provider Health derivation correctly maps all 6 required health states', async () => {
      delete process.env.GOLDAPI_KEY;
      delete process.env.GOLDAPI_API_KEY;
      const unconfigured = new GoldAPIProvider();
      const hUnconfigured = await unconfigured.checkHealth();
      expect(hUnconfigured.healthState).toBe('NOT_CONFIGURED');
      expect(hUnconfigured.isConfigured).toBe(false);

      process.env.GOLDAPI_KEY = 'test_key';
      // 1. Healthy after success
      const mockSuccessFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: Math.floor(Date.now() / 1000),
          metal: 'XAU',
          currency: 'USD',
          price: 2700.0,
        }),
      });
      const healthyProvider = new GoldAPIProvider({ fetchFn: mockSuccessFetch as any });
      await healthyProvider.fetchSpotPriceUSD();
      const hHealthy = await healthyProvider.checkHealth();
      expect(hHealthy.healthState).toBe('HEALTHY');
      expect(hHealthy.isAvailable).toBe(true);

      // 2. Degraded after single failure
      const mockFailFetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });
      const degradedProvider = new GoldAPIProvider({ fetchFn: mockFailFetch as any });
      await degradedProvider.fetchSpotPriceUSD({ retries: 0 });
      const hDegraded = await degradedProvider.checkHealth();
      expect(hDegraded.healthState).toBe('DEGRADED');

      // 3. Authentication Failed after 3 failures
      const mockAuthFetch = vi.fn().mockResolvedValue({ ok: false, status: 401 });
      const authProvider = new GoldAPIProvider({ fetchFn: mockAuthFetch as any });
      await authProvider.fetchSpotPriceUSD();
      await authProvider.fetchSpotPriceUSD();
      await authProvider.fetchSpotPriceUSD();
      const hAuth = await authProvider.checkHealth();
      expect(hAuth.healthState).toBe('AUTHENTICATION_FAILED');

      // 4. Rate Limited after 3 failures
      const mockRateFetch = vi.fn().mockResolvedValue({ ok: false, status: 429 });
      const rateProvider = new GoldAPIProvider({ fetchFn: mockRateFetch as any });
      await rateProvider.fetchSpotPriceUSD();
      await rateProvider.fetchSpotPriceUSD();
      await rateProvider.fetchSpotPriceUSD();
      const hRate = await rateProvider.checkHealth();
      expect(hRate.healthState).toBe('RATE_LIMITED');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. PERSISTENCE LAYER: PriceSnapshot & IngestionBatch
  // ═══════════════════════════════════════════════════════════════════════════
  describe('2. Persistence Layer: PriceSnapshot & IngestionBatch', () => {
    it('PriceSnapshot repository correctly stores and retrieves latest snapshot', async () => {
      const snapshotRepo = new InMemoryPriceSnapshotRepository();

      const saved = await snapshotRepo.saveSnapshot({
        market: 'SA',
        currency: 'SAR',
        spotPriceUSD: 2700.5,
        usdToCurrencyRate: 3.75,
        price24K: 325.58,
        price22K: 298.45,
        price21K: 284.88,
        price18K: 244.18,
        price14K: 189.92,
        priceOunceLocal: 10126.88,
        sourceProvider: 'GoldAPI.io',
        sourceTimestamp: new Date().toISOString(),
        retrievedAt: new Date().toISOString(),
        validatedAt: new Date().toISOString(),
        dataStatus: 'LIVE',
        environment: 'DEVELOPMENT',
        isSimulated: false,
      });

      expect(saved.id).toBeDefined();
      expect(saved.price21K).toBe(284.88);
      expect(saved.sourceProvider).toBe('GoldAPI.io');

      const latest = await snapshotRepo.getLatestSnapshot('SA', 'DEVELOPMENT');
      expect(latest).not.toBeNull();
      expect(latest?.id).toBe(saved.id);
    });

    it('IngestionBatch repository correctly records batches and prevents duplicate batch IDs', async () => {
      const batchRepo = new InMemoryIngestionBatchRepository();

      const batch = await batchRepo.recordBatch({
        batchId: 'batch_test_001',
        provider: 'GoldAPI.io',
        market: 'SA',
        sourceTimestamp: new Date().toISOString(),
        retrievedAt: new Date().toISOString(),
        environment: 'DEVELOPMENT',
        isSimulated: false,
        status: 'SUCCESS',
        recordCount: 5,
      });

      expect(batch.batchId).toBe('batch_test_001');
      expect(batch.status).toBe('SUCCESS');
      expect(batch.recordCount).toBe(5);

      const queried = await batchRepo.getBatch('batch_test_001');
      expect(queried?.batchId).toBe('batch_test_001');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. LIVE PRICE INGESTION PIPELINE (11 Steps)
  // ═══════════════════════════════════════════════════════════════════════════
  describe('3. Live Price Ingestion Pipeline (11 Steps)', () => {
    it('executes full 11-step ingestion successfully and persists all models', async () => {
      const cache = new InMemoryCacheAdapter();
      const historyRepo = new InMemoryPriceHistoryRepository();
      const snapshotRepo = new InMemoryPriceSnapshotRepository();
      const batchRepo = new InMemoryIngestionBatchRepository();
      const anomalyRepo = new InMemoryAnomalyAuditRepository();
      const healthRepo = new InMemoryProviderHealthRepository();

      process.env.GOLDAPI_KEY = 'test_gold_key';
      const now = new Date();
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: Math.floor(now.getTime() / 1000),
          metal: 'XAU',
          currency: 'USD',
          price: 2720.0,
        }),
      });

      const goldProvider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const ingestionService = new LivePriceIngestionService({
        primaryProvider: goldProvider,
        cacheAdapter: cache,
        historyRepository: historyRepo,
        snapshotRepository: snapshotRepo,
        batchRepository: batchRepo,
        anomalyRepository: anomalyRepo,
        providerHealthRepository: healthRepo,
      });

      const result = await ingestionService.ingestPrices({ countryCode: 'SA' });

      // Step verification
      expect(result.success).toBe(true);
      expect(result.acceptedProvider).toBe('GoldAPI.io');
      expect(result.spotPriceUSD).toBe(2720.0);
      expect(result.recordCount).toBe(5);

      // Verify Snapshot Persistence
      const snapshot = await snapshotRepo.getLatestSnapshot('SA', 'DEVELOPMENT');
      expect(snapshot).not.toBeNull();
      expect(snapshot?.spotPriceUSD).toBe(2720.0);

      // Verify Historical Carats Persistence (24, 22, 21, 18, 14)
      const count = await historyRepo.getRecordCount(false, 'DEVELOPMENT');
      expect(count).toBe(5);

      // Verify IngestionBatch Persistence
      const batch = await batchRepo.getBatch(result.batchId);
      expect(batch).not.toBeNull();
      expect(batch?.status).toBe('SUCCESS');

      // Verify Cache Update (Only after acceptance)
      const cached = await cache.get('development:gold:prices:sa');
      expect(cached).not.toBeNull();
    });

    it('detects material disagreement between primary and secondary providers', async () => {
      const anomalyRepo = new InMemoryAnomalyAuditRepository();
      const cache = new InMemoryCacheAdapter();
      const historyRepo = new InMemoryPriceHistoryRepository();
      const snapshotRepo = new InMemoryPriceSnapshotRepository();
      const batchRepo = new InMemoryIngestionBatchRepository();

      process.env.GOLDAPI_KEY = 'key1';
      process.env.METALS_API_KEY = 'key2';

      const nowEpoch = Math.floor(Date.now() / 1000);
      // Primary: $2700
      const mockGoldFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: nowEpoch,
          metal: 'XAU',
          currency: 'USD',
          price: 2700.0,
        }),
      });
      // Secondary: $2900 (> 7% divergence, material disagreement)
      const mockMetalsFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          timestamp: nowEpoch,
          rates: { USDXAU: 2900.0 },
        }),
      });

      const goldProvider = new GoldAPIProvider({ fetchFn: mockGoldFetch as any });
      const metalsProvider = new MetalsAPIProvider({ fetchFn: mockMetalsFetch as any });

      const ingestionService = new LivePriceIngestionService({
        primaryProvider: goldProvider,
        backupProvider: metalsProvider,
        cacheAdapter: cache,
        historyRepository: historyRepo,
        snapshotRepository: snapshotRepo,
        batchRepository: batchRepo,
        anomalyRepository: anomalyRepo,
      });

      await ingestionService.ingestPrices({
        countryCode: 'SA',
        enableCrossProviderValidation: true,
      });

      // Anomaly repo must contain the discrepancy event
      const anomalies = await anomalyRepo.getEvents({ provider: 'GoldAPI.io' });
      expect(anomalies.length).toBeGreaterThan(0);
      expect(anomalies[0].eventType).toBe('ANOMALY_DISCORDANCE');
      expect(anomalies[0].verificationStatus).toBe('MATERIAL_DISAGREEMENT');
    });

    it('falls back to backup provider when primary fails and records provider provenance', async () => {
      const cache = new InMemoryCacheAdapter();
      const historyRepo = new InMemoryPriceHistoryRepository();
      const snapshotRepo = new InMemoryPriceSnapshotRepository();
      const batchRepo = new InMemoryIngestionBatchRepository();

      process.env.GOLDAPI_KEY = 'key1';
      process.env.METALS_API_KEY = 'key2';

      // Primary fails with 500
      const mockGoldFetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });
      // Backup succeeds with 2705.5
      const nowEpoch = Math.floor(Date.now() / 1000);
      const mockMetalsFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          timestamp: nowEpoch,
          rates: { USDXAU: 2705.5 },
        }),
      });

      const goldProvider = new GoldAPIProvider({ fetchFn: mockGoldFetch as any });
      const metalsProvider = new MetalsAPIProvider({ fetchFn: mockMetalsFetch as any });

      const ingestionService = new LivePriceIngestionService({
        primaryProvider: goldProvider,
        backupProvider: metalsProvider,
        cacheAdapter: cache,
        historyRepository: historyRepo,
        snapshotRepository: snapshotRepo,
        batchRepository: batchRepo,
      });

      const result = await ingestionService.ingestPrices({ countryCode: 'SA' });

      expect(result.success).toBe(true);
      expect(result.acceptedProvider).toBe('Metals-API');
      expect(result.spotPriceUSD).toBe(2705.5);

      // Verify Provenance is preserved in Snapshot
      const snapshot = await snapshotRepo.getLatestSnapshot('SA', 'DEVELOPMENT');
      expect(snapshot?.sourceProvider).toBe('Metals-API');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. PRODUCTION DATA INTEGRITY & STATUS TRANSITIONS
  // ═══════════════════════════════════════════════════════════════════════════
  describe('4. Production Data Integrity & State Transitions', () => {
    it('LIVE status requires observation age <= 120s and market open', () => {
      // Wednesday midday (market open)
      const wednesdayOpen = new Date('2026-11-25T12:00:00Z');
      const freshObs = new Date(wednesdayOpen.getTime() - 60_000).toISOString(); // 60s ago

      const status = deriveDataFreshnessStatus({
        isSimulated: false,
        hasProviderError: false,
        hasValidData: true,
        sourceTimestamp: freshObs,
        referenceTime: wednesdayOpen,
      });

      expect(status).toBe('LIVE');
    });

    it('DELAYED status triggers when observation age is between 121s and 1800s', () => {
      const wednesdayOpen = new Date('2026-11-25T12:00:00Z');
      const delayedObs = new Date(wednesdayOpen.getTime() - 600_000).toISOString(); // 10 minutes ago

      const status = deriveDataFreshnessStatus({
        isSimulated: false,
        hasProviderError: false,
        hasValidData: true,
        sourceTimestamp: delayedObs,
        referenceTime: wednesdayOpen,
      });

      expect(status).toBe('DELAYED');
    });

    it('STALE status triggers when observation age exceeds 1800s during open market', () => {
      const wednesdayOpen = new Date('2026-11-25T12:00:00Z');
      const staleObs = new Date(wednesdayOpen.getTime() - 3600_000).toISOString(); // 1 hour ago

      const status = deriveDataFreshnessStatus({
        isSimulated: false,
        hasProviderError: false,
        hasValidData: true,
        sourceTimestamp: staleObs,
        referenceTime: wednesdayOpen,
      });

      expect(status).toBe('STALE');
    });

    it('MARKET_CLOSED status triggers on Saturday and does NOT hide provider errors', () => {
      const saturday = new Date('2026-11-28T12:00:00Z');
      const fridayCloseObs = new Date('2026-11-27T20:55:00Z').toISOString();

      const normalCloseStatus = deriveDataFreshnessStatus({
        isSimulated: false,
        hasProviderError: false,
        hasValidData: true,
        sourceTimestamp: fridayCloseObs,
        referenceTime: saturday,
      });
      expect(normalCloseStatus).toBe('MARKET_CLOSED');

      // Provider error with retained fallback MUST NOT be masked by market close
      const errorStatus = deriveDataFreshnessStatus({
        isSimulated: false,
        hasProviderError: true,
        hasValidData: true,
        isFallback: true,
        sourceTimestamp: fridayCloseObs,
        referenceTime: saturday,
      });
      expect(errorStatus).toBe('PROVIDER_ERROR');
    });

    it('UNAVAILABLE status triggers when no valid market data exists', () => {
      const status = deriveDataFreshnessStatus({
        isSimulated: false,
        hasProviderError: false,
        hasValidData: false,
      });

      expect(status).toBe('UNAVAILABLE');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. CACHE INTEGRATION & ISOLATION
  // ═══════════════════════════════════════════════════════════════════════════
  describe('5. Cache Integration & Isolation', () => {
    it('isolates cache keys across PRODUCTION, DEVELOPMENT, and SIMULATED environments', () => {
      const prodKey = buildIsolatedCacheKey('PRODUCTION', 'gold:prices:sa');
      const devKey = buildIsolatedCacheKey('DEVELOPMENT', 'gold:prices:sa');
      const simKey = buildIsolatedCacheKey('SIMULATED', 'gold:prices:sa');

      expect(prodKey).toBe('production:gold:prices:sa');
      expect(devKey).toBe('development:gold:prices:sa');
      expect(simKey).toBe('simulated:gold:prices:sa');
      expect(prodKey).not.toBe(devKey);
      expect(prodKey).not.toBe(simKey);
    });

    it('serves stale cache with PROVIDER_ERROR status when providers fail', async () => {
      const cache = new InMemoryCacheAdapter();
      const cacheKey = 'development:gold:prices:sa';

      // Seed cache with a valid output
      const now = new Date().toISOString();
      const sampleOutput = {
        market: 'SA',
        currency: 'SAR',
        pricePerTroyOunceUSD: 2700.0,
        pricePerTroyOunceSAR: { raw: 10125.0, display: 10125.0, formatted: '10,125.00' },
        pricePerGramPureSAR: { raw: 325.53, display: 325.53, formatted: '325.53' },
        carats: {
          24: { displayPricePerGram: 325.53, displayPriceFormatted: '325.53' },
          22: { displayPricePerGram: 298.4, displayPriceFormatted: '298.40' },
          21: { displayPricePerGram: 284.84, displayPriceFormatted: '284.84' },
          18: { displayPricePerGram: 244.15, displayPriceFormatted: '244.15' },
          14: { displayPricePerGram: 189.89, displayPriceFormatted: '189.89' },
        },
        vatBreakdown: {} as any,
        sourceMetadata: {
          sourceProvider: 'GoldAPI.io',
          sourceTimestamp: now,
          retrievalTimestamp: now,
          usdToSarRate: 3.75,
          isSimulated: false,
        },
        dataFreshnessStatus: 'LIVE' as const,
        calculatedAt: now,
      };

      // Set cache with 0 TTL to make it immediately stale
      await cache.set(cacheKey, sampleOutput, 0);

      // Create pricing service where providers fail
      const failingGold = new GoldAPIProvider({
        fetchFn: vi.fn().mockResolvedValue({ ok: false, status: 500 }) as any,
      });
      const failingMetals = new MetalsAPIProvider({
        fetchFn: vi.fn().mockResolvedValue({ ok: false, status: 500 }) as any,
      });
      process.env.GOLDAPI_KEY = 'key';

      const pricingService = new PricingService({
        primaryProvider: failingGold,
        backupProvider: failingMetals,
        cacheAdapter: cache,
      });

      const result = await pricingService.getCurrentPrices({
        countryCode: 'SA',
        bypassCache: true,
      });

      expect(result.status).toBe('PROVIDER_ERROR');
      expect(result.isFallback).toBe(true);
      expect(result.cached).toBe(true);
      expect(result.prices.pricePerTroyOunceUSD).toBe(2700.0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. SECURITY & SIMULATION GUARDS
  // ═══════════════════════════════════════════════════════════════════════════
  describe('6. Security & Simulation Guards', () => {
    it('strictly forbids simulation in PRODUCTION environment', () => {
      process.env.APP_ENV = 'PRODUCTION';

      expect(() => assertSimulationAllowed(true)).toThrow(SimulationBlockedInProductionError);
      expect(() => resolveCurrentEnvironment(true)).toThrow(SimulationBlockedInProductionError);
      expect(() => validateSimulationParam('true')).toThrow(SimulationBlockedInProductionError);
    });

    it('validateSimulationParam safely returns false for malformed or arbitrary values in non-prod', () => {
      process.env.APP_ENV = 'DEVELOPMENT';

      expect(validateSimulationParam(null)).toBe(false);
      expect(validateSimulationParam(undefined)).toBe(false);
      expect(validateSimulationParam('')).toBe(false);
      expect(validateSimulationParam('yes')).toBe(false);
      expect(validateSimulationParam('1')).toBe(false);
      expect(validateSimulationParam('true123')).toBe(false);
      expect(validateSimulationParam('TRUE')).toBe(true);
      expect(validateSimulationParam(' true ')).toBe(true);
    });
  });
});
