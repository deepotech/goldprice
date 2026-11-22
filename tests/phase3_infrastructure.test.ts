import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// ═══════════════════════════════════════════════════════════════════════════
// GROUP 1: Prisma Schema & Migration Consistency
// ═══════════════════════════════════════════════════════════════════════════
describe('GROUP 1: Prisma Schema & Migration Consistency', () => {
  const schemaPath = path.join(process.cwd(), 'prisma', 'schema.prisma');
  const migrationPath = path.join(
    process.cwd(),
    'prisma',
    'migrations',
    '20261122000000_init_persistent_infrastructure',
    'migration.sql'
  );

  it('Prisma schema file exists and defines all 5 required models', () => {
    expect(fs.existsSync(schemaPath)).toBe(true);
    const content = fs.readFileSync(schemaPath, 'utf8');

    expect(content).toContain('model PriceSnapshot');
    expect(content).toContain('model HistoricalPrice');
    expect(content).toContain('model ProviderHealth');
    expect(content).toContain('model AnomalyEvent');
    expect(content).toContain('model IngestionBatch');
  });

  it('Prisma schema uses explicit Decimal types for all financial values (zero floats)', () => {
    const content = fs.readFileSync(schemaPath, 'utf8');

    // Spot and carat prices must be Decimal(12, 4)
    expect(content).toContain('spotPriceUSD        Decimal  @db.Decimal(12, 4)');
    expect(content).toContain('price24K            Decimal  @db.Decimal(12, 4)');
    expect(content).toContain('pricePerGram      Decimal  @db.Decimal(12, 4)');

    // Exchange rates must be Decimal(14, 6)
    expect(content).toContain('usdToCurrencyRate   Decimal  @db.Decimal(14, 6)');
    expect(content).toContain('exchangeRateToUSD Decimal  @db.Decimal(14, 6)');

    // No Float in models
    expect(content).not.toMatch(/Float/);
  });

  it('Migration SQL exists and contains corresponding PostgreSQL DDL statements', () => {
    expect(fs.existsSync(migrationPath)).toBe(true);
    const sql = fs.readFileSync(migrationPath, 'utf8');

    expect(sql).toContain('CREATE TABLE "price_snapshots"');
    expect(sql).toContain('CREATE TABLE "historical_prices"');
    expect(sql).toContain('CREATE TABLE "provider_health"');
    expect(sql).toContain('CREATE TABLE "anomaly_events"');
    expect(sql).toContain('CREATE TABLE "ingestion_batches"');

    // Verify unique composite constraint on historical_prices
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "historical_prices_market_carat_sourceProvider_sourceTimesta_key"'
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GROUP 2: Strict Data Environment Isolation
// ═══════════════════════════════════════════════════════════════════════════
import {
  validateDataEnvironment,
  resolveCurrentEnvironment,
  buildIsolatedCacheKey,
  assertRecordEnvironmentMatch,
} from '@/domain/environment/environment-guard';
import { EnvironmentIsolationError } from '@/domain/environment/types';

describe('GROUP 2: Strict Data Environment Isolation', () => {
  it('validateDataEnvironment accepts valid environments and normalizes case', () => {
    expect(validateDataEnvironment('production')).toBe('PRODUCTION');
    expect(validateDataEnvironment('DEVELOPMENT')).toBe('DEVELOPMENT');
    expect(validateDataEnvironment('simulated')).toBe('SIMULATED');
  });

  it('validateDataEnvironment fails closed on missing, null, or invalid input', () => {
    expect(() => validateDataEnvironment(null)).toThrow(EnvironmentIsolationError);
    expect(() => validateDataEnvironment(undefined)).toThrow(EnvironmentIsolationError);
    expect(() => validateDataEnvironment('')).toThrow(EnvironmentIsolationError);
    expect(() => validateDataEnvironment('STAGING_INVALID')).toThrow(EnvironmentIsolationError);
  });

  it('resolveCurrentEnvironment returns SIMULATED when isSimulated is true', () => {
    expect(resolveCurrentEnvironment(true)).toBe('SIMULATED');
  });

  it('buildIsolatedCacheKey prefixes keys deterministically by environment', () => {
    const prodKey = buildIsolatedCacheKey('PRODUCTION', 'gold:prices:sa');
    const simKey = buildIsolatedCacheKey('SIMULATED', 'gold:prices:sa');
    const devKey = buildIsolatedCacheKey('DEVELOPMENT', 'gold:prices:sa');

    expect(prodKey).toBe('production:gold:prices:sa');
    expect(simKey).toBe('simulated:gold:prices:sa');
    expect(devKey).toBe('development:gold:prices:sa');
    expect(prodKey).not.toBe(simKey);
  });

  it('assertRecordEnvironmentMatch prevents cross-environment contamination', () => {
    // Valid cases
    expect(() =>
      assertRecordEnvironmentMatch(
        { environment: 'PRODUCTION', isSimulated: false },
        'PRODUCTION'
      )
    ).not.toThrow();

    expect(() =>
      assertRecordEnvironmentMatch(
        { environment: 'SIMULATED', isSimulated: true },
        'SIMULATED'
      )
    ).not.toThrow();

    // Contamination: simulated record in production environment
    expect(() =>
      assertRecordEnvironmentMatch(
        { environment: 'PRODUCTION', isSimulated: true },
        'PRODUCTION'
      )
    ).toThrow(EnvironmentIsolationError);

    // Contamination: production record claiming to be simulated
    expect(() =>
      assertRecordEnvironmentMatch(
        { environment: 'SIMULATED', isSimulated: false },
        'SIMULATED'
      )
    ).toThrow(EnvironmentIsolationError);

    // Environment mismatch
    expect(() =>
      assertRecordEnvironmentMatch(
        { environment: 'DEVELOPMENT', isSimulated: false },
        'PRODUCTION'
      )
    ).toThrow(EnvironmentIsolationError);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GROUP 3: Price History Repository (Idempotency, Pagination, Date Ranges)
// ═══════════════════════════════════════════════════════════════════════════
import { InMemoryPriceHistoryRepository } from '@/domain/history/price-history-repository';

describe('GROUP 3: Price History Repository Behavior', () => {
  it('saves price observation with source timestamps and decimal precision', async () => {
    const repo = new InMemoryPriceHistoryRepository();
    const saved = await repo.saveRecord({
      countryCode: 'SA',
      carat: 24,
      pricePerGram: 325.53,
      currency: 'SAR',
      spotPriceUSD: 2700.5,
      exchangeRateToUSD: 3.75,
      provider: 'GoldAPI.io',
      sourceTimestamp: '2026-11-22T10:00:00.000Z',
      retrievalTimestamp: '2026-11-22T10:00:01.500Z',
      validationStatus: 'VALIDATED',
      environment: 'PRODUCTION',
      isSimulated: false,
    });

    expect(saved.id).toBeDefined();
    expect(saved.pricePerGram).toBe(325.53);
    expect(saved.spotPriceUSD).toBe(2700.5);
    expect(saved.sourceTimestamp).toBe('2026-11-22T10:00:00.000Z');
  });

  it('idempotent deduplication: identical tick updates rather than creates duplicate', async () => {
    const repo = new InMemoryPriceHistoryRepository();
    const tick = {
      countryCode: 'SA' as const,
      carat: 21 as const,
      pricePerGram: 284.84,
      currency: 'SAR',
      spotPriceUSD: 2700.0,
      exchangeRateToUSD: 3.75,
      provider: 'GoldAPI.io',
      sourceTimestamp: '2026-11-22T10:00:00.000Z',
      retrievalTimestamp: '2026-11-22T10:00:01.000Z',
      validationStatus: 'VALIDATED' as const,
      environment: 'PRODUCTION' as const,
      isSimulated: false,
    };

    // First ingestion
    const first = await repo.saveRecordIdempotent(tick);
    // Duplicate ingestion with updated price
    const second = await repo.saveRecordIdempotent({ ...tick, pricePerGram: 284.9 });

    expect(first.id).toBe(second.id);
    expect(second.pricePerGram).toBe(284.9);
    expect(await repo.getRecordCount(false)).toBe(1);
  });

  it('bounded date-range queries filter accurately on sinceTimestamp and untilTimestamp', async () => {
    const repo = new InMemoryPriceHistoryRepository();
    const base = {
      countryCode: 'SA' as const,
      carat: 21 as const,
      pricePerGram: 284.84,
      currency: 'SAR',
      spotPriceUSD: 2700.0,
      exchangeRateToUSD: 3.75,
      provider: 'GoldAPI.io',
      retrievalTimestamp: '2026-11-22T10:00:01.000Z',
      validationStatus: 'VALIDATED' as const,
      environment: 'PRODUCTION' as const,
      isSimulated: false,
    };

    await repo.saveRecord({ ...base, sourceTimestamp: '2026-11-20T10:00:00.000Z' });
    await repo.saveRecord({ ...base, sourceTimestamp: '2026-11-21T10:00:00.000Z' });
    await repo.saveRecord({ ...base, sourceTimestamp: '2026-11-22T10:00:00.000Z' });

    // Range between 21st and 22nd
    const results = await repo.getHistory({
      countryCode: 'SA',
      sinceTimestamp: '2026-11-21T00:00:00.000Z',
      untilTimestamp: '2026-11-21T23:59:59.000Z',
    });

    expect(results).toHaveLength(1);
    expect(results[0].sourceTimestamp).toBe('2026-11-21T10:00:00.000Z');
  });

  it('pagination bounds limit and offset correctly', async () => {
    const repo = new InMemoryPriceHistoryRepository();
    const base = {
      countryCode: 'SA' as const,
      carat: 21 as const,
      pricePerGram: 284.84,
      currency: 'SAR',
      spotPriceUSD: 2700.0,
      exchangeRateToUSD: 3.75,
      provider: 'GoldAPI.io',
      retrievalTimestamp: '2026-11-22T10:00:01.000Z',
      validationStatus: 'VALIDATED' as const,
      environment: 'PRODUCTION' as const,
      isSimulated: false,
    };

    for (let i = 1; i <= 5; i++) {
      await repo.saveRecord({
        ...base,
        sourceTimestamp: `2026-11-22T10:0${i}:00.000Z`,
        pricePerGram: 284.0 + i,
      });
    }

    const page1 = await repo.getHistory({ countryCode: 'SA', limit: 2, offset: 0 });
    const page2 = await repo.getHistory({ countryCode: 'SA', limit: 2, offset: 2 });

    expect(page1).toHaveLength(2);
    expect(page2).toHaveLength(2);
    // Page 1 has most recent ticks
    expect(page1[0].sourceTimestamp).toBe('2026-11-22T10:05:00.000Z');
    expect(page2[0].sourceTimestamp).toBe('2026-11-22T10:03:00.000Z');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GROUP 4: Persistent Anomaly Audit Repository
// ═══════════════════════════════════════════════════════════════════════════
import { InMemoryAnomalyAuditRepository } from '@/domain/anomaly/in-memory-anomaly-repository';

describe('GROUP 4: Persistent Anomaly Audit Repository', () => {
  it('persists anomaly event preserving original candidate price without mutation', async () => {
    const repo = new InMemoryAnomalyAuditRepository();
    const event = await repo.saveEvent({
      provider: 'GoldAPI.io',
      eventType: 'ANOMALY_DISCORDANCE',
      severity: 'CRITICAL',
      action: 'REJECT_SUSPICIOUS',
      originalPriceUSD: 5400.0, // Candidate abnormal price
      referencePriceUSD: 2700.0, // Baseline previous price
      secondaryPriceUSD: 2702.0, // Disagreeing secondary
      changePercent: 100.0,
      secondaryDiffPercent: 99.85,
      sourceTimestamp: '2026-11-22T12:00:00.000Z',
      verificationStatus: 'SUSPECTED_CORRUPTED_TICK',
      reasonAr: 'تعارض حاد مع المزود الثانوي بنسبة 99.85%',
      environment: 'PRODUCTION',
      isSimulated: false,
      metadata: { raw: { price: 5400 } },
    });

    expect(event.id).toBeDefined();
    expect(event.originalPriceUSD).toBe(5400.0);
    expect(event.referencePriceUSD).toBe(2700.0);
    expect(event.severity).toBe('CRITICAL');
    expect(event.environment).toBe('PRODUCTION');
  });

  it('queries anomaly events filtered by severity and environment', async () => {
    const repo = new InMemoryAnomalyAuditRepository();

    await repo.saveEvent({
      provider: 'GoldAPI.io',
      eventType: 'LEGITIMATE_MARKET_SHOCK',
      severity: 'INFO',
      action: 'ACCEPT_VERIFIED',
      originalPriceUSD: 2800.0,
      changePercent: 3.7,
      sourceTimestamp: '2026-11-22T11:00:00.000Z',
      verificationStatus: 'VERIFIED',
      reasonAr: 'صدمة سوقية معتمدة',
      environment: 'PRODUCTION',
      isSimulated: false,
    });

    await repo.saveEvent({
      provider: 'GoldAPI.io',
      eventType: 'ANOMALY_DISCORDANCE',
      severity: 'CRITICAL',
      action: 'REJECT_SUSPICIOUS',
      originalPriceUSD: 4000.0,
      changePercent: 48.0,
      sourceTimestamp: '2026-11-22T12:00:00.000Z',
      verificationStatus: 'REJECTED',
      reasonAr: 'بيانات غير سليمة',
      environment: 'PRODUCTION',
      isSimulated: false,
    });

    const criticalOnly = await repo.getEvents({ severity: 'CRITICAL', environment: 'PRODUCTION' });
    expect(criticalOnly).toHaveLength(1);
    expect(criticalOnly[0].originalPriceUSD).toBe(4000.0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GROUP 5: Shared Cache Adapter & Redis Architecture
// ═══════════════════════════════════════════════════════════════════════════
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';

describe('GROUP 5: Shared Cache Architecture', () => {
  it('InMemoryCacheAdapter implements ISharedCacheAdapter with backendType IN_MEMORY', () => {
    const cache = new InMemoryCacheAdapter();
    expect(cache.backendType).toBe('IN_MEMORY');
  });

  it('supports TTL and lazy expiration', async () => {
    const cache = new InMemoryCacheAdapter();
    await cache.set('test:key', { price: 2700 }, 1); // 1 sec TTL

    expect(await cache.get('test:key')).toEqual({ price: 2700 });

    // Immediate metadata check
    const meta = await cache.getWithMetadata('test:key');
    expect(meta?.metadata.isStale).toBe(false);
    expect(meta?.metadata.ttlSeconds).toBe(1);
  });

  it('getStale returns expired cached value during disaster recovery / provider outages', async () => {
    const cache = new InMemoryCacheAdapter();
    // Simulate expired entry by setting negative TTL
    await cache.set('emergency:key', { price: 2700 }, -1);

    // Standard read returns null because it is expired
    expect(await cache.get('emergency:key')).toBeNull();

    // getStale returns the expired value with isStale: true
    const stale = await cache.getStale<{ price: number }>('emergency:key');
    expect(stale).not.toBeNull();
    expect(stale?.value.price).toBe(2700);
    expect(stale?.metadata.isStale).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GROUP 6: London Time & Daylight Saving Time (DST) Precision
// ═══════════════════════════════════════════════════════════════════════════
import {
  isGlobalGoldMarketClosed,
  getLondonMarketTime,
  evaluateMarketAndDataStatus,
  deriveDataFreshnessStatus,
} from '@/domain/status/data-status-manager';

describe('GROUP 6: London Time & Daylight Saving Time (DST) Precision', () => {
  // 1. Winter Friday before market close (20:59 UTC = 20:59 GMT -> OPEN)
  it('1. Friday before market close in winter (20:59 UTC) is OPEN', () => {
    const winterFriOpen = new Date('2026-01-23T20:59:00.000Z');
    expect(isGlobalGoldMarketClosed(winterFriOpen)).toBe(false);
  });

  // 2. Winter Friday at market close (21:00 UTC = 21:00 GMT -> CLOSED)
  it('2. Friday at market close in winter (21:00 UTC) is CLOSED', () => {
    const winterFriClose = new Date('2026-01-23T21:00:00.000Z');
    expect(isGlobalGoldMarketClosed(winterFriClose)).toBe(true);
  });

  // 3. Summer Friday before market close (19:59 UTC = 20:59 BST -> OPEN)
  it('3. Friday before market close in summer (19:59 UTC = 20:59 BST) is OPEN', () => {
    const summerFriOpen = new Date('2026-07-24T19:59:00.000Z');
    expect(isGlobalGoldMarketClosed(summerFriOpen)).toBe(false);
  });

  // 4. Summer Friday at market close (20:00 UTC = 21:00 BST -> CLOSED)
  it('4. Friday at market close in summer (20:00 UTC = 21:00 BST) is CLOSED', () => {
    const summerFriClose = new Date('2026-07-24T20:00:00.000Z');
    expect(isGlobalGoldMarketClosed(summerFriClose)).toBe(true);
  });

  // 5. Sunday before market opening in winter (21:59 UTC = 21:59 GMT -> CLOSED)
  it('5. Sunday before market opening in winter (21:59 UTC) is CLOSED', () => {
    const winterSunClosed = new Date('2026-01-25T21:59:00.000Z');
    expect(isGlobalGoldMarketClosed(winterSunClosed)).toBe(true);
  });

  // 6. Sunday at market opening in winter (22:00 UTC = 22:00 GMT -> OPEN)
  it('6. Sunday at market opening in winter (22:00 UTC) is OPEN', () => {
    const winterSunOpen = new Date('2026-01-25T22:00:00.000Z');
    expect(isGlobalGoldMarketClosed(winterSunOpen)).toBe(false);
  });

  // 7. Sunday at market opening in summer (21:00 UTC = 22:00 BST -> OPEN)
  it('7. Sunday at market opening in summer (21:00 UTC = 22:00 BST) is OPEN', () => {
    const summerSunOpen = new Date('2026-07-26T21:00:00.000Z');
    expect(isGlobalGoldMarketClosed(summerSunOpen)).toBe(false);

    // Before open in summer (20:59 UTC = 21:59 BST -> CLOSED)
    const summerSunClosed = new Date('2026-07-26T20:59:00.000Z');
    expect(isGlobalGoldMarketClosed(summerSunClosed)).toBe(true);
  });

  // 8. UK Daylight Saving Time detection
  it('8. getLondonMarketTime correctly identifies GMT vs BST', () => {
    const winter = getLondonMarketTime(new Date('2026-01-15T12:00:00.000Z'));
    const summer = getLondonMarketTime(new Date('2026-07-15T12:00:00.000Z'));

    expect(winter.isBST).toBe(false);
    expect(summer.isBST).toBe(true);
  });

  // 9. Stale data while market is closed (> 72 hours age) returns STALE
  it('9. Stale data (> 72 hours) while market is closed returns STALE, not MARKET_CLOSED', () => {
    const saturday = new Date('2026-11-21T14:00:00.000Z');
    // Tick is 4 days old (from Tuesday)
    const fourDaysOld = new Date(saturday.getTime() - 4 * 24 * 3600 * 1000).toISOString();

    const status = deriveDataFreshnessStatus({
      isSimulated: false,
      hasProviderError: false,
      hasValidData: true,
      sourceTimestamp: fourDaysOld,
      referenceTime: saturday,
    });

    expect(status).toBe('STALE');
  });

  // 10. Provider failure while market is closed is NOT masked by MARKET_CLOSED
  it('10. Provider failure while market is closed returns PROVIDER_ERROR', () => {
    const saturday = new Date('2026-11-21T14:00:00.000Z');
    const recentTimestamp = new Date(saturday.getTime() - 60 * 1000).toISOString();

    const status = deriveDataFreshnessStatus({
      isSimulated: false,
      hasProviderError: true,
      hasValidData: true,
      isFallback: true,
      sourceTimestamp: recentTimestamp,
      referenceTime: saturday,
    });

    expect(status).toBe('PROVIDER_ERROR');
  });

  // Separation of Market Schedule and Data Quality States
  it('evaluateMarketAndDataStatus reports distinct marketState and dataQualityState', () => {
    const saturday = new Date('2026-11-21T14:00:00.000Z');
    const freshTimestamp = new Date(saturday.getTime() - 30 * 1000).toISOString();

    const report = evaluateMarketAndDataStatus({
      isSimulated: false,
      hasProviderError: false,
      hasValidData: true,
      sourceTimestamp: freshTimestamp,
      referenceTime: saturday,
    });

    expect(report.marketScheduleState).toBe('MARKET_CLOSED');
    expect(report.dataQualityState).toBe('HEALTHY');
    expect(report.overallStatus).toBe('MARKET_CLOSED');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GROUP 7: Provider Health Persistence & Monitoring
// ═══════════════════════════════════════════════════════════════════════════
import { InMemoryProviderHealthRepository } from '@/domain/monitoring/in-memory-provider-health-repository';

describe('GROUP 7: Provider Health Persistence & Monitoring', () => {
  it('records provider health observation without credentials', async () => {
    const repo = new InMemoryProviderHealthRepository();
    const recorded = await repo.recordHealth({
      provider: 'GoldAPI.io',
      status: 'READY',
      isConfigured: true,
      isAvailable: true,
      lastSuccessfulRequestAt: '2026-11-22T12:00:00.000Z',
      consecutiveFailures: 0,
      lastLatencyMs: 145,
      environment: 'PRODUCTION',
      checkedAt: '2026-11-22T12:00:01.000Z',
    });

    expect(recorded.provider).toBe('GoldAPI.io');
    expect(recorded.status).toBe('READY');
    expect(recorded.lastLatencyMs).toBe(145);
    expect(recorded.environment).toBe('PRODUCTION');
  });

  it('retrieves health by provider and environment', async () => {
    const repo = new InMemoryProviderHealthRepository();
    await repo.recordHealth({
      provider: 'Metals-API',
      status: 'NOT_CONFIGURED',
      isConfigured: false,
      isAvailable: false,
      consecutiveFailures: 0,
      environment: 'PRODUCTION',
      checkedAt: '2026-11-22T12:00:00.000Z',
    });

    const retrieved = await repo.getHealth('Metals-API', 'PRODUCTION');
    expect(retrieved).not.toBeNull();
    expect(retrieved?.status).toBe('NOT_CONFIGURED');
    expect(retrieved?.isConfigured).toBe(false);
  });
});
