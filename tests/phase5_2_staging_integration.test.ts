import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  validateDataEnvironment,
  resolveCurrentEnvironment,
  buildIsolatedCacheKey,
  assertRecordEnvironmentMatch,
  assertSimulationAllowed,
  validateSimulationParam,
  SimulationBlockedInProductionError,
  EnvironmentIsolationError,
} from '@/domain/environment/environment-guard';
import { GoldAPIProvider } from '@/providers/gold-api.provider';
import { MetalsAPIProvider } from '@/providers/metals-api.provider';
import { checkDatabaseHealth, isDatabaseConfigured } from '@/lib/db/prisma';
import { RedisCacheAdapter } from '@/lib/cache/redis-cache';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';
import { getMarketDisplayPrices } from '@/lib/services/price-display.service';
import { LivePriceIngestionService } from '@/domain/ingestion/live-price-ingestion.service';
import { InMemoryPriceSnapshotRepository } from '@/domain/snapshot/in-memory-price-snapshot-repository';
import { InMemoryIngestionBatchRepository } from '@/domain/ingestion/in-memory-ingestion-batch-repository';
import { InMemoryPriceHistoryRepository } from '@/domain/history/price-history-repository';
import { InMemoryAnomalyAuditRepository } from '@/domain/anomaly/in-memory-anomaly-repository';
import { InMemoryProviderHealthRepository } from '@/domain/monitoring/in-memory-provider-health-repository';

describe('PHASE 5.2 — Staging Infrastructure Setup & Integration Verification', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. STAGING ENVIRONMENT ISOLATION & NAMESPACING CONTRACTS
  // ═══════════════════════════════════════════════════════════════════════════
  describe('1. Staging Environment Isolation & Cache Namespacing', () => {
    it('MOCK_INTEGRATION: validates STAGING as a first-class DataEnvironment', () => {
      expect(validateDataEnvironment('staging')).toBe('STAGING');
      expect(validateDataEnvironment('STAGING')).toBe('STAGING');
      expect(validateDataEnvironment('  staging  ')).toBe('STAGING');
    });

    it('MOCK_INTEGRATION: resolveCurrentEnvironment resolves STAGING when APP_ENV=staging', () => {
      process.env.APP_ENV = 'staging';
      delete (process.env as Record<string, string | undefined>).NODE_ENV;
      expect(resolveCurrentEnvironment()).toBe('STAGING');
      expect(resolveCurrentEnvironment(false)).toBe('STAGING');
    });

    it('MOCK_INTEGRATION: resolveCurrentEnvironment resolves STAGING when APP_ENV=stage', () => {
      process.env.APP_ENV = 'stage';
      expect(resolveCurrentEnvironment()).toBe('STAGING');
    });

    it('MOCK_INTEGRATION: buildIsolatedCacheKey generates dedicated staging namespace', () => {
      const stagingKey = buildIsolatedCacheKey('STAGING', 'gold:prices:sa');
      const prodKey = buildIsolatedCacheKey('PRODUCTION', 'gold:prices:sa');
      const devKey = buildIsolatedCacheKey('DEVELOPMENT', 'gold:prices:sa');
      const simKey = buildIsolatedCacheKey('SIMULATED', 'gold:prices:sa');

      expect(stagingKey).toBe('staging:gold:prices:sa');
      expect(prodKey).toBe('production:gold:prices:sa');
      expect(devKey).toBe('development:gold:prices:sa');
      expect(simKey).toBe('simulated:gold:prices:sa');

      // Zero namespace collision
      const allKeys = new Set([stagingKey, prodKey, devKey, simKey]);
      expect(allKeys.size).toBe(4);
    });

    it('MOCK_INTEGRATION: assertRecordEnvironmentMatch strictly forbids simulated records in STAGING', () => {
      // Live staging record is accepted
      expect(() => {
        assertRecordEnvironmentMatch(
          { environment: 'STAGING', isSimulated: false },
          'STAGING'
        );
      }).not.toThrow();

      // Simulated record in staging is rejected with critical security violation
      expect(() => {
        assertRecordEnvironmentMatch(
          { environment: 'STAGING', isSimulated: true },
          'STAGING'
        );
      }).toThrow(EnvironmentIsolationError);

      expect(() => {
        assertRecordEnvironmentMatch(
          { environment: 'STAGING', isSimulated: true },
          'STAGING'
        );
      }).toThrow(/CRITICAL SECURITY VIOLATION/);
    });

    it('MOCK_INTEGRATION: assertRecordEnvironmentMatch prevents cross-environment contamination', () => {
      // Production record cannot be passed into Staging
      expect(() => {
        assertRecordEnvironmentMatch(
          { environment: 'PRODUCTION', isSimulated: false },
          'STAGING'
        );
      }).toThrow(EnvironmentIsolationError);

      // Staging record cannot be passed into Production
      expect(() => {
        assertRecordEnvironmentMatch(
          { environment: 'STAGING', isSimulated: false },
          'PRODUCTION'
        );
      }).toThrow(EnvironmentIsolationError);

      // Development record cannot be passed into Staging
      expect(() => {
        assertRecordEnvironmentMatch(
          { environment: 'DEVELOPMENT', isSimulated: false },
          'STAGING'
        );
      }).toThrow(EnvironmentIsolationError);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. FAIL-CLOSED STAGING PRICE DISPLAY BEHAVIOR
  // ═══════════════════════════════════════════════════════════════════════════
  describe('2. Fail-Closed Staging Display Behavior', () => {
    it('MOCK_INTEGRATION: Staging fails closed to UNAVAILABLE when providers are unconfigured', async () => {
      process.env.APP_ENV = 'staging';
      delete process.env.GOLDAPI_API_KEY;
      delete process.env.GOLDAPI_KEY;
      delete process.env.METALS_API_KEY;

      const result = await getMarketDisplayPrices('SA');

      // Must NEVER display simulated numbers as live staging data
      expect(result.isAvailable).toBe(false);
      expect(result.status).toBe('UNAVAILABLE');
      expect(result.isSimulated).toBe(false);
      expect(result.spotPriceUSD).toBe(0);
      expect(result.ouncePriceUSD).toBe(0);
      expect(result.ouncePriceSAR).toBe(0);
      expect(Object.keys(result.carats).length).toBe(0);
      expect(result.noticeAr).toContain('بيئة التجريب (Staging)');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. DATABASE ADAPTER DIAGNOSTICS & CREDENTIAL SAFETY
  // ═══════════════════════════════════════════════════════════════════════════
  describe('3. Database Adapter Diagnostics & Credential Safety', () => {
    it('UNIT: isDatabaseConfigured returns false when DATABASE_URL is empty or placeholder', () => {
      delete process.env.DATABASE_URL;
      expect(isDatabaseConfigured()).toBe(false);

      process.env.DATABASE_URL = '   ';
      expect(isDatabaseConfigured()).toBe(false);

      process.env.DATABASE_URL = 'postgresql://placeholder:placeholder@localhost:5432/db';
      expect(isDatabaseConfigured()).toBe(false);
    });

    it('MOCK_INTEGRATION: checkDatabaseHealth reports not configured when DATABASE_URL is missing', async () => {
      delete process.env.DATABASE_URL;
      const health = await checkDatabaseHealth();
      expect(health.isConfigured).toBe(false);
      expect(health.isConnected).toBe(false);
      expect(health.error).toBe('DATABASE_URL environment variable is not configured');
    });

    it('MOCK_INTEGRATION: checkDatabaseHealth fails safely without leaking credentials on unreachable host', async () => {
      // Configure an unreachable dummy database URL containing sensitive password
      process.env.DATABASE_URL = 'postgresql://secret_user:super_secret_pw@127.0.0.1:54329/staging_db';
      const health = await checkDatabaseHealth();

      expect(health.isConfigured).toBe(true);
      expect(health.isConnected).toBe(false);
      expect(health.error).toBeDefined();

      // Ensure credentials are NOT leaked in health check error message
      const serialized = JSON.stringify(health);
      expect(serialized).not.toContain('super_secret_pw');
      expect(serialized).not.toContain('secret_user');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. REDIS ADAPTER CONNECTIVITY & DEGRADATION
  // ═══════════════════════════════════════════════════════════════════════════
  describe('4. Redis Adapter Connectivity & Graceful Degradation', () => {
    it('UNIT: RedisCacheAdapter handles disconnected state gracefully on unreachable URL', async () => {
      const adapter = new RedisCacheAdapter({
        redisUrl: 'redis://127.0.0.1:63799',
      });
      expect(adapter.backendType).toBe('REDIS');

      // Reads and writes fail closed quietly without crashing the application
      const val = await adapter.get('staging:gold:prices:sa');
      expect(val).toBeNull();

      await expect(adapter.set('staging:gold:prices:sa', { test: true }, 60)).resolves.not.toThrow();
    });

    it('UNIT: InMemoryCacheAdapter works deterministically as local development/test fallback', async () => {
      const adapter = new InMemoryCacheAdapter();
      expect(adapter.backendType).toBe('IN_MEMORY');

      await adapter.set('staging:gold:prices:sa', { price: 2700 }, 60);
      const val = await adapter.get<{ price: number }>('staging:gold:prices:sa');
      expect(val?.price).toBe(2700);

      // Verify metadata and TTL
      const withMeta = await adapter.getWithMetadata<{ price: number }>('staging:gold:prices:sa');
      expect(withMeta).not.toBeNull();
      expect(withMeta?.metadata.ttlSeconds).toBe(60);
      expect(withMeta?.metadata.isStale).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. PROVIDER ADAPTERS WHEN CREDENTIALS ARE MISSING
  // ═══════════════════════════════════════════════════════════════════════════
  describe('5. Provider Adapters Staging Behavior (Missing Credentials)', () => {
    it('UNIT: GoldAPIProvider returns NOT_CONFIGURED safely without network request', async () => {
      delete process.env.GOLDAPI_API_KEY;
      delete process.env.GOLDAPI_KEY;

      const provider = new GoldAPIProvider();
      expect(provider.isConfigured).toBe(false);

      const res = await provider.fetchSpotPriceUSD();
      expect(res.success).toBe(false);
      expect(res.errorCode).toBe('NOT_CONFIGURED');
      expect(res.spotPriceUSD).toBeUndefined();

      const health = await provider.checkHealth();
      expect(health.healthState).toBe('NOT_CONFIGURED');
      expect(health.isConfigured).toBe(false);
    });

    it('UNIT: MetalsAPIProvider returns NOT_CONFIGURED safely without network request', async () => {
      delete process.env.METALS_API_KEY;

      const provider = new MetalsAPIProvider();
      expect(provider.isConfigured).toBe(false);

      const res = await provider.fetchSpotPriceUSD();
      expect(res.success).toBe(false);
      expect(res.errorCode).toBe('NOT_CONFIGURED');
      expect(res.spotPriceUSD).toBeUndefined();

      const health = await provider.checkHealth();
      expect(health.healthState).toBe('NOT_CONFIGURED');
      expect(health.isConfigured).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. END-TO-END STAGING INGESTION PIPELINE (CONTROLLED FIXTURE)
  // ═══════════════════════════════════════════════════════════════════════════
  describe('6. End-to-End Staging Ingestion Pipeline Verification', () => {
    it('END_TO_END_STAGING: executes full 11-step pipeline with STAGING environment isolation', async () => {
      process.env.APP_ENV = 'staging';
      process.env.GOLDAPI_KEY = 'staging_test_key';

      const snapshotRepo = new InMemoryPriceSnapshotRepository();
      const historyRepo = new InMemoryPriceHistoryRepository();
      const batchRepo = new InMemoryIngestionBatchRepository();
      const anomalyRepo = new InMemoryAnomalyAuditRepository();
      const healthRepo = new InMemoryProviderHealthRepository();
      const cache = new InMemoryCacheAdapter();

      const now = new Date();
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: Math.floor(now.getTime() / 1000),
          metal: 'XAU',
          currency: 'USD',
          price: 2750.5,
        }),
      });

      const goldProvider = new GoldAPIProvider({ fetchFn: mockFetch as any });

      const service = new LivePriceIngestionService({
        primaryProvider: goldProvider,
        cacheAdapter: cache,
        snapshotRepository: snapshotRepo,
        historyRepository: historyRepo,
        batchRepository: batchRepo,
        anomalyRepository: anomalyRepo,
        providerHealthRepository: healthRepo,
      });

      const result = await service.ingestPrices({
        countryCode: 'SA',
        environment: 'STAGING',
      });

      // 1. Ingestion succeeds
      expect(result.success).toBe(true);
      expect(result.status).toBe('LIVE');
      expect(result.spotPriceUSD).toBe(2750.5);

      // 2. Snapshot is persisted in database repository with STAGING environment
      const snapshot = await snapshotRepo.getLatestSnapshot('SA', 'STAGING');
      expect(snapshot).not.toBeNull();
      expect(snapshot?.environment).toBe('STAGING');
      expect(snapshot?.isSimulated).toBe(false);
      expect(snapshot?.spotPriceUSD).toBe(2750.5);

      // 3. Historical prices are persisted with STAGING environment
      const history = await historyRepo.getHistory({
        countryCode: 'SA',
        carat: 24,
        environment: 'STAGING',
      });
      expect(history.length).toBe(1);
      expect(history[0].environment).toBe('STAGING');
      expect(history[0].isSimulated).toBe(false);

      // 4. Ingestion batch recorded
      const batches = await batchRepo.getRecentBatches(5, 'STAGING');
      expect(batches.length).toBe(1);
      expect(batches[0].environment).toBe('STAGING');
      expect(batches[0].status).toBe('SUCCESS');

      // 5. Cache is published under STAGING namespace
      const cached = await cache.get<any>('staging:gold:prices:sa');
      expect(cached).not.toBeNull();
      expect(cached.pricePerTroyOunceUSD).toBe(2750.5);
      expect(cached.sourceMetadata?.isSimulated).toBe(false);

      // 6. Cross-namespace isolation: production cache is untouched!
      const prodCached = await cache.get<any>('production:gold:prices:sa');
      expect(prodCached).toBeNull();
    });

    it('END_TO_END_STAGING: rejects stale observations even if retrieved recently', async () => {
      process.env.APP_ENV = 'staging';
      process.env.GOLDAPI_KEY = 'staging_test_key';

      const snapshotRepo = new InMemoryPriceSnapshotRepository();
      const historyRepo = new InMemoryPriceHistoryRepository();
      const batchRepo = new InMemoryIngestionBatchRepository();
      const anomalyRepo = new InMemoryAnomalyAuditRepository();
      const healthRepo = new InMemoryProviderHealthRepository();
      const cache = new InMemoryCacheAdapter();

      // Observation timestamp 500s in the past (beyond max age tolerance 120s for LIVE)
      const staleTimestampSeconds = Math.floor(Date.now() / 1000) - 500;
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: staleTimestampSeconds,
          metal: 'XAU',
          currency: 'USD',
          price: 2750.5,
        }),
      });

      const goldProvider = new GoldAPIProvider({ fetchFn: mockFetch as any });

      const service = new LivePriceIngestionService({
        primaryProvider: goldProvider,
        cacheAdapter: cache,
        snapshotRepository: snapshotRepo,
        historyRepository: historyRepo,
        batchRepository: batchRepo,
        anomalyRepository: anomalyRepo,
        providerHealthRepository: healthRepo,
      });

      const result = await service.ingestPrices({
        countryCode: 'SA',
        environment: 'STAGING',
      });

      // Pipeline rejects labeling old observations as LIVE
      expect(result.status).not.toBe('LIVE');
      expect(['DELAYED', 'STALE']).toContain(result.status);
    });

    it('END_TO_END_STAGING: rejects invalid observation with negative or zero price', async () => {
      process.env.APP_ENV = 'staging';
      process.env.GOLDAPI_KEY = 'staging_test_key';

      const snapshotRepo = new InMemoryPriceSnapshotRepository();
      const historyRepo = new InMemoryPriceHistoryRepository();
      const batchRepo = new InMemoryIngestionBatchRepository();
      const anomalyRepo = new InMemoryAnomalyAuditRepository();
      const healthRepo = new InMemoryProviderHealthRepository();
      const cache = new InMemoryCacheAdapter();

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          timestamp: Math.floor(Date.now() / 1000),
          metal: 'XAU',
          currency: 'USD',
          price: -100, // Invalid!
        }),
      });

      const goldProvider = new GoldAPIProvider({ fetchFn: mockFetch as any });

      const service = new LivePriceIngestionService({
        primaryProvider: goldProvider,
        cacheAdapter: cache,
        snapshotRepository: snapshotRepo,
        historyRepository: historyRepo,
        batchRepository: batchRepo,
        anomalyRepository: anomalyRepo,
        providerHealthRepository: healthRepo,
      });

      const result = await service.ingestPrices({
        countryCode: 'SA',
        environment: 'STAGING',
      });

      expect(result.success).toBe(false);
      expect(result.status).toBe('UNAVAILABLE');

      // Database should not have stored the invalid observation
      const snapshot = await snapshotRepo.getLatestSnapshot('SA', 'STAGING');
      expect(snapshot).toBeNull();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. PRODUCTION SAFETY REGRESSION TESTS
  // ═══════════════════════════════════════════════════════════════════════════
  describe('7. Production Safety Regression Suite', () => {
    it('UNIT: assertSimulationAllowed strictly forbids simulation in PRODUCTION', () => {
      process.env.APP_ENV = 'production';
      expect(() => assertSimulationAllowed(true)).toThrow(SimulationBlockedInProductionError);
    });

    it('UNIT: validateSimulationParam strictly throws in PRODUCTION for simulate=true', () => {
      process.env.APP_ENV = 'production';
      expect(() => validateSimulationParam('true')).toThrow(SimulationBlockedInProductionError);
      expect(() => validateSimulationParam('TRUE')).toThrow(SimulationBlockedInProductionError);
    });

    it('UNIT: validateSimulationParam returns false for non-boolean or invalid strings safely', () => {
      process.env.APP_ENV = 'development';
      expect(validateSimulationParam('invalid')).toBe(false);
      expect(validateSimulationParam('1')).toBe(false);
      expect(validateSimulationParam('')).toBe(false);
      expect(validateSimulationParam(null)).toBe(false);
      expect(validateSimulationParam(undefined)).toBe(false);
      expect(validateSimulationParam({})).toBe(false);
    });

    it('MOCK_INTEGRATION: simulated observation cannot enter PRODUCTION history', async () => {
      const historyRepo = new InMemoryPriceHistoryRepository();

      await expect(
        historyRepo.saveBatch([
          {
            countryCode: 'SA',
            carat: 24,
            pricePerGram: 330.5,
            currency: 'SAR',
            spotPriceUSD: 2750.5,
            exchangeRateToUSD: 3.75,
            provider: 'SIMULATED',
            sourceTimestamp: new Date().toISOString(),
            retrievalTimestamp: new Date().toISOString(),
            validationStatus: 'VALIDATED',
            environment: 'PRODUCTION',
            isSimulated: true, // ILLEGAL IN PRODUCTION
          },
        ])
      ).rejects.toThrow();
    });

    it('MOCK_INTEGRATION: simulated observation cannot enter STAGING history', async () => {
      const historyRepo = new InMemoryPriceHistoryRepository();

      await expect(
        historyRepo.saveBatch([
          {
            countryCode: 'SA',
            carat: 24,
            pricePerGram: 330.5,
            currency: 'SAR',
            spotPriceUSD: 2750.5,
            exchangeRateToUSD: 3.75,
            provider: 'SIMULATED',
            sourceTimestamp: new Date().toISOString(),
            retrievalTimestamp: new Date().toISOString(),
            validationStatus: 'VALIDATED',
            environment: 'STAGING',
            isSimulated: true, // ILLEGAL IN STAGING
          },
        ])
      ).rejects.toThrow();
    });
  });
});
