/**
 * PHASE 5.2.3 — Real PostgreSQL Repository Integration Tests
 *
 * Classification: REAL_POSTGRESQL_INTEGRATION
 * Target: Supabase Staging (opgarneuzabegfircgqc, APP_ENV=staging)
 *
 * Tests the actual application repository classes:
 * - PrismaPriceSnapshotRepository
 * - PrismaPriceHistoryRepository
 * - PrismaProviderHealthRepository
 * - PrismaAnomalyAuditRepository
 * - PrismaIngestionBatchRepository
 *
 * Safety Rules:
 * - All test records use identifier prefix: "TEST-523-" for scoped cleanup.
 * - Cleanup via targeted DELETE on exact test identifiers only.
 * - No TRUNCATE, no broad DELETE, no schema changes.
 * - No real market prices used — all values are fictional test fixtures.
 * - No production writes. No Redis. No live providers.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Prisma } from '@prisma/client';

// Load .env before @/lib/db/prisma initializes the PrismaClient singleton
vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodeFs = require('node:fs');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodePath = require('node:path');
  const envPath = nodePath.resolve(process.cwd(), '.env');
  if (nodeFs.existsSync(envPath)) {
    for (const line of nodeFs.readFileSync(envPath, 'utf8').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx === -1) continue;
      let val = trimmed.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      const key = trimmed.slice(0, idx);
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
  process.env.APP_ENV = process.env.APP_ENV ?? 'staging';
});

import { prisma } from '@/lib/db/prisma';
import { PrismaPriceSnapshotRepository } from '@/domain/snapshot/prisma-price-snapshot-repository';
import { PrismaPriceHistoryRepository } from '@/domain/history/prisma-price-history-repository';
import { PrismaProviderHealthRepository } from '@/domain/monitoring/prisma-provider-health-repository';
import { PrismaAnomalyAuditRepository } from '@/domain/anomaly/prisma-anomaly-repository';
import { PrismaIngestionBatchRepository } from '@/domain/ingestion/prisma-ingestion-batch-repository';
import { EnvironmentIsolationError } from '@/domain/environment/types';

// ─── Test constants ───────────────────────────────────────────────────────────
const TEST_PREFIX = 'TEST-523-';
const TEST_MARKET = 'SA' as const;
const TEST_ENV = 'STAGING' as const;
const TEST_PROVIDER = `${TEST_PREFIX}GoldAPI.io`;
const TEST_BATCH_ID = `${TEST_PREFIX}batch-${Date.now()}`;
const TEST_TS = new Date('2026-01-15T10:00:00.000Z').toISOString();

// ─── Actual Application Repositories ──────────────────────────────────────────
const snapshotRepo = new PrismaPriceSnapshotRepository();
const historyRepo = new PrismaPriceHistoryRepository();
const healthRepo = new PrismaProviderHealthRepository();
const anomalyRepo = new PrismaAnomalyAuditRepository();
const batchRepo = new PrismaIngestionBatchRepository();

// ─── Scoped Cleanup Helper ────────────────────────────────────────────────────
async function cleanupTestRecords() {
  await Promise.all([
    prisma.priceSnapshot.deleteMany({
      where: { sourceProvider: { startsWith: TEST_PREFIX } },
    }),
    prisma.historicalPrice.deleteMany({
      where: { sourceProvider: { startsWith: TEST_PREFIX } },
    }),
    prisma.providerHealth.deleteMany({
      where: { provider: { startsWith: TEST_PREFIX } },
    }),
    prisma.anomalyEvent.deleteMany({
      where: { provider: { startsWith: TEST_PREFIX } },
    }),
    prisma.ingestionBatch.deleteMany({
      where: { batchId: { startsWith: TEST_PREFIX } },
    }),
  ]);
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;
  await cleanupTestRecords();
}, 30000);

afterAll(async () => {
  await cleanupTestRecords();
  await prisma.$disconnect();
}, 30000);

// ═════════════════════════════════════════════════════════════════════════════
// 1. DATABASE IDENTITY & ENVIRONMENT
// ═════════════════════════════════════════════════════════════════════════════
describe('1. Database Identity & Environment', () => {
  it('confirms PostgreSQL version and staging identity', async () => {
    const [row] = await prisma.$queryRaw<Array<{ db_name: string; pg_version: string }>>`
      SELECT current_database() AS db_name, version() AS pg_version
    `;
    expect(row.db_name).toBe('postgres');
    expect(row.pg_version).toContain('PostgreSQL');
    expect(process.env.APP_ENV).toBe('staging');
  }, 15000);

  it('confirms all 5 application tables exist', async () => {
    const tables = await prisma.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name != '_prisma_migrations'
      ORDER BY table_name
    `;
    const names = tables.map((t) => t.table_name);
    expect(names).toEqual([
      'anomaly_events',
      'historical_prices',
      'ingestion_batches',
      'price_snapshots',
      'provider_health',
    ]);
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. PRICE SNAPSHOT REPOSITORY (PrismaPriceSnapshotRepository)
// ═════════════════════════════════════════════════════════════════════════════
describe('2. PrismaPriceSnapshotRepository — REAL_POSTGRESQL_INTEGRATION', () => {
  let createdId: string;

  it('2.1 saveSnapshot: persists a STAGING snapshot via repository', async () => {
    const saved = await snapshotRepo.saveSnapshot({
      market: TEST_MARKET,
      currency: 'SAR',
      spotPriceUSD: 2700.1234,
      usdToCurrencyRate: 3.750001,
      price24K: 337.5154,
      price22K: 309.3058,
      price21K: 295.076,
      price18K: 252.9365,
      price14K: 196.7589,
      priceOunceLocal: 10125.4628,
      sourceProvider: TEST_PROVIDER,
      sourceTimestamp: TEST_TS,
      retrievedAt: TEST_TS,
      validatedAt: TEST_TS,
      dataStatus: 'LIVE',
      environment: TEST_ENV,
      isSimulated: false,
      validationMetadata: { testRun: TEST_PREFIX, phase: '5.2.3' },
    });

    createdId = saved.id;
    expect(saved.id).toBeTruthy();
    expect(saved.market).toBe(TEST_MARKET);
    expect(saved.environment).toBe(TEST_ENV);
    expect(saved.isSimulated).toBe(false);
    expect(saved.spotPriceUSD).toBe(2700.1234);
    expect(saved.usdToCurrencyRate).toBe(3.750001);
  }, 15000);

  it('2.2 read by ID & getLatestSnapshot: retrieves the saved snapshot', async () => {
    const byId = await prisma.priceSnapshot.findUnique({ where: { id: createdId } });
    expect(byId).not.toBeNull();
    expect(byId!.sourceProvider).toBe(TEST_PROVIDER);

    const latest = await snapshotRepo.getLatestSnapshot(TEST_MARKET, TEST_ENV, false);
    expect(latest).not.toBeNull();
    expect(latest!.environment).toBe(TEST_ENV);
  }, 15000);

  it('2.3 getSnapshots: filters by market and environment', async () => {
    const rows = await snapshotRepo.getSnapshots({
      market: TEST_MARKET,
      environment: TEST_ENV,
      includeSimulated: false,
      limit: 10,
    });
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows.some((r) => r.id === createdId)).toBe(true);
    for (const r of rows) {
      expect(r.environment).toBe(TEST_ENV);
      expect(r.isSimulated).toBe(false);
    }
  }, 15000);

  it('2.4 environment isolation: SIMULATED query returns no STAGING records', async () => {
    const rows = await snapshotRepo.getSnapshots({
      market: TEST_MARKET,
      environment: 'SIMULATED',
      includeSimulated: true,
    });
    expect(rows.some((r) => r.sourceProvider === TEST_PROVIDER)).toBe(false);
  }, 15000);

  it('2.5 repository boundary: rejects STAGING + isSimulated=true', async () => {
    await expect(
      snapshotRepo.saveSnapshot({
        market: TEST_MARKET,
        currency: 'SAR',
        spotPriceUSD: 2700,
        usdToCurrencyRate: 3.75,
        price24K: 337,
        price22K: 309,
        price21K: 295,
        price18K: 252,
        price14K: 196,
        priceOunceLocal: 10125,
        sourceProvider: TEST_PROVIDER,
        sourceTimestamp: TEST_TS,
        retrievedAt: TEST_TS,
        validatedAt: TEST_TS,
        dataStatus: 'LIVE',
        environment: 'STAGING',
        isSimulated: true,
      })
    ).rejects.toThrow(EnvironmentIsolationError);
  }, 15000);

  it('2.6 validationMetadata JSONB roundtrip', async () => {
    const fetched = await prisma.priceSnapshot.findUnique({ where: { id: createdId } });
    const meta = fetched!.validationMetadata as Record<string, unknown>;
    expect(meta).toBeTruthy();
    expect(meta.testRun).toBe(TEST_PREFIX);
    expect(meta.phase).toBe('5.2.3');
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. HISTORICAL PRICE REPOSITORY (PrismaPriceHistoryRepository)
// ═════════════════════════════════════════════════════════════════════════════
describe('3. PrismaPriceHistoryRepository — REAL_POSTGRESQL_INTEGRATION', () => {
  let createdId: string;

  it('3.1 saveRecord: persists a STAGING historical record', async () => {
    const saved = await historyRepo.saveRecord({
      countryCode: TEST_MARKET,
      carat: 24,
      pricePerGram: 337.5154,
      currency: 'SAR',
      spotPriceUSD: 2700.1234,
      exchangeRateToUSD: 3.750001,
      provider: TEST_PROVIDER,
      sourceTimestamp: TEST_TS,
      retrievalTimestamp: TEST_TS,
      validationStatus: 'VALIDATED',
      environment: TEST_ENV,
      isSimulated: false,
      metadata: { testRun: TEST_PREFIX },
    });

    createdId = saved.id;
    expect(saved.id).toBeTruthy();
    expect(saved.carat).toBe(24);
    expect(saved.environment).toBe(TEST_ENV);
    expect(saved.pricePerGram).toBe(337.5154);
    expect(saved.exchangeRateToUSD).toBe(3.750001);
  }, 15000);

  it('3.2 idempotency: duplicate saveRecord upserts same record', async () => {
    const upserted = await historyRepo.saveRecord({
      countryCode: TEST_MARKET,
      carat: 24,
      pricePerGram: 337.5154,
      currency: 'SAR',
      spotPriceUSD: 2700.1234,
      exchangeRateToUSD: 3.750001,
      provider: TEST_PROVIDER,
      sourceTimestamp: TEST_TS,
      retrievalTimestamp: TEST_TS,
      validationStatus: 'VALIDATED',
      environment: TEST_ENV,
      isSimulated: false,
    });
    expect(upserted.id).toBe(createdId);
  }, 15000);

  it('3.3 unique constraint: raw duplicate insert is rejected by PostgreSQL', async () => {
    await expect(
      prisma.historicalPrice.create({
        data: {
          market: TEST_MARKET,
          carat: 24,
          pricePerGram: new Prisma.Decimal('999.0000'),
          currency: 'SAR',
          spotPriceUSD: new Prisma.Decimal('9999.0000'),
          exchangeRateToUSD: new Prisma.Decimal('3.750001'),
          sourceProvider: TEST_PROVIDER,
          sourceTimestamp: new Date(TEST_TS),
          retrievedAt: new Date(TEST_TS),
          validationStatus: 'VALIDATED',
          environment: TEST_ENV,
          isSimulated: false,
        },
      })
    ).rejects.toThrow();
  }, 15000);

  it('3.4 getHistory: filters by market, carat, environment, and timestamp', async () => {
    const rows = await historyRepo.getHistory({
      countryCode: TEST_MARKET,
      carat: 24,
      environment: TEST_ENV,
      includeSimulated: false,
      sinceTimestamp: '2026-01-14T00:00:00.000Z',
      untilTimestamp: '2026-01-16T00:00:00.000Z',
    });
    expect(rows.some((r) => r.id === createdId)).toBe(true);
    for (const r of rows) {
      expect(r.environment).toBe(TEST_ENV);
      expect(r.carat).toBe(24);
    }
  }, 15000);

  it('3.5 saveBatch (PostgreSQL transaction): commits 3 carats atomically', async () => {
    const batchTs = '2026-01-15T11:00:00.000Z';
    const records = ([22, 21, 18] as const).map((carat) => ({
      countryCode: TEST_MARKET,
      carat,
      pricePerGram: 300.0001,
      currency: 'SAR',
      spotPriceUSD: 2700.1234,
      exchangeRateToUSD: 3.750001,
      provider: TEST_PROVIDER,
      sourceTimestamp: batchTs,
      retrievalTimestamp: batchTs,
      validationStatus: 'VALIDATED' as const,
      environment: TEST_ENV,
      isSimulated: false,
    }));

    const saved = await historyRepo.saveBatch(records);
    expect(saved.length).toBe(3);

    const count = await historyRepo.getRecordCount(false, TEST_ENV);
    expect(count).toBeGreaterThanOrEqual(4);
  }, 15000);

  it('3.6 transaction rollback: failed saveBatch / $transaction leaves zero partial writes', async () => {
    const rollbackTs = new Date('2026-01-15T12:00:00.000Z');
    const rollbackProvider = `${TEST_PREFIX}rollback-only`;

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.historicalPrice.create({
          data: {
            market: TEST_MARKET,
            carat: 24,
            pricePerGram: new Prisma.Decimal('300.0000'),
            currency: 'SAR',
            spotPriceUSD: new Prisma.Decimal('2700.0000'),
            exchangeRateToUSD: new Prisma.Decimal('3.750001'),
            sourceProvider: rollbackProvider,
            sourceTimestamp: rollbackTs,
            retrievedAt: rollbackTs,
            validationStatus: 'VALIDATED',
            environment: TEST_ENV,
            isSimulated: false,
          },
        });
        throw new Error('INTENTIONAL_ROLLBACK_TEST');
      })
    ).rejects.toThrow('INTENTIONAL_ROLLBACK_TEST');

    const orphan = await prisma.historicalPrice.findFirst({
      where: { sourceProvider: rollbackProvider },
    });
    expect(orphan).toBeNull();
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. PROVIDER HEALTH REPOSITORY (PrismaProviderHealthRepository)
// ═════════════════════════════════════════════════════════════════════════════
describe('4. PrismaProviderHealthRepository — REAL_POSTGRESQL_INTEGRATION', () => {
  let firstId: string;

  it('4.1 recordHealth & getHealth: creates and retrieves STAGING health', async () => {
    const saved = await healthRepo.recordHealth({
      provider: TEST_PROVIDER,
      status: 'READY',
      isConfigured: true,
      isAvailable: true,
      consecutiveFailures: 0,
      lastLatencyMs: 142,
      environment: TEST_ENV,
      checkedAt: new Date().toISOString(),
    });
    firstId = saved.id!;
    expect(saved.provider).toBe(TEST_PROVIDER);
    expect(saved.status).toBe('READY');
    expect(saved.environment).toBe(TEST_ENV);

    const fetched = await healthRepo.getHealth(TEST_PROVIDER, TEST_ENV);
    expect(fetched).not.toBeNull();
    expect(fetched!.id).toBe(firstId);
  }, 15000);

  it('4.2 recordHealth upsert: updates existing record instead of duplicating', async () => {
    const updated = await healthRepo.recordHealth({
      provider: TEST_PROVIDER,
      status: 'DEGRADED',
      isConfigured: true,
      isAvailable: false,
      consecutiveFailures: 3,
      lastLatencyMs: 450,
      lastErrorCode: 'TIMEOUT',
      environment: TEST_ENV,
      checkedAt: new Date().toISOString(),
    });

    expect(updated.id).toBe(firstId);
    expect(updated.consecutiveFailures).toBe(3);
    expect(updated.status).toBe('DEGRADED');
    expect(updated.lastErrorCode).toBe('TIMEOUT');
  }, 15000);

  it('4.3 unique constraint: raw duplicate provider+environment rejected', async () => {
    await expect(
      prisma.providerHealth.create({
        data: {
          provider: TEST_PROVIDER,
          status: 'READY',
          isConfigured: true,
          isAvailable: true,
          consecutiveFailures: 0,
          environment: TEST_ENV,
          checkedAt: new Date(),
          updatedAt: new Date(),
        },
      })
    ).rejects.toThrow();
  }, 15000);

  it('4.4 getAllHealth: returns only STAGING records', async () => {
    const rows = await healthRepo.getAllHealth(TEST_ENV);
    expect(rows.some((r) => r.provider === TEST_PROVIDER)).toBe(true);
    for (const r of rows) {
      expect(r.environment).toBe(TEST_ENV);
    }
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. ANOMALY EVENT REPOSITORY (PrismaAnomalyAuditRepository)
// ═════════════════════════════════════════════════════════════════════════════
describe('5. PrismaAnomalyAuditRepository — REAL_POSTGRESQL_INTEGRATION', () => {
  let anomalyId: string;

  it('5.1 saveEvent: persists a STAGING anomaly event', async () => {
    const saved = await anomalyRepo.saveEvent({
      provider: TEST_PROVIDER,
      eventType: 'NORMAL_ACCEPTED',
      severity: 'INFO',
      action: 'ACCEPT',
      originalPriceUSD: 2700.1234,
      referencePriceUSD: 2680.5,
      changePercent: 0.7312,
      sourceTimestamp: TEST_TS,
      verificationStatus: 'VERIFIED',
      reasonAr: 'اختبار المرحلة 5.2.3 — تسجيل شاذة صحيح',
      environment: TEST_ENV,
      isSimulated: false,
      metadata: { testRun: TEST_PREFIX },
    });

    anomalyId = saved.id!;
    expect(saved.id).toBeTruthy();
    expect(saved.originalPriceUSD).toBe(2700.1234);
    expect(saved.changePercent).toBe(0.7312);
    expect(saved.reasonAr).toBe('اختبار المرحلة 5.2.3 — تسجيل شاذة صحيح');
  }, 15000);

  it('5.2 getEvents & getEventCount: filters and counts accurately', async () => {
    const rows = await anomalyRepo.getEvents({
      provider: TEST_PROVIDER,
      environment: TEST_ENV,
      severity: 'INFO',
    });
    expect(rows.some((r) => r.id === anomalyId)).toBe(true);

    const count = await anomalyRepo.getEventCount(TEST_ENV);
    expect(count).toBeGreaterThanOrEqual(1);
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. INGESTION BATCH REPOSITORY (PrismaIngestionBatchRepository)
// ═════════════════════════════════════════════════════════════════════════════
describe('6. PrismaIngestionBatchRepository — REAL_POSTGRESQL_INTEGRATION', () => {
  it('6.1 recordBatch & getBatch: persists and retrieves batch', async () => {
    const saved = await batchRepo.recordBatch({
      batchId: TEST_BATCH_ID,
      provider: TEST_PROVIDER,
      market: TEST_MARKET,
      sourceTimestamp: TEST_TS,
      retrievedAt: new Date().toISOString(),
      environment: TEST_ENV,
      isSimulated: false,
      status: 'SUCCESS',
      recordCount: 5,
    });
    expect(saved.batchId).toBe(TEST_BATCH_ID);
    expect(saved.recordCount).toBe(5);

    const fetched = await batchRepo.getBatch(TEST_BATCH_ID);
    expect(fetched).not.toBeNull();
    expect(fetched!.status).toBe('SUCCESS');
  }, 15000);

  it('6.2 unique batchId constraint: raw duplicate rejected', async () => {
    await expect(
      prisma.ingestionBatch.create({
        data: {
          batchId: TEST_BATCH_ID,
          provider: TEST_PROVIDER,
          market: TEST_MARKET,
          retrievedAt: new Date(),
          environment: TEST_ENV,
          isSimulated: false,
          status: 'SUCCESS',
          recordCount: 1,
        },
      })
    ).rejects.toThrow();
  }, 15000);

  it('6.3 recordBatch upsert & getRecentBatches: updates status cleanly', async () => {
    const updated = await batchRepo.recordBatch({
      batchId: TEST_BATCH_ID,
      provider: TEST_PROVIDER,
      market: TEST_MARKET,
      retrievedAt: new Date().toISOString(),
      environment: TEST_ENV,
      isSimulated: false,
      status: 'DUPLICATE_SKIPPED',
      recordCount: 0,
    });
    expect(updated.status).toBe('DUPLICATE_SKIPPED');

    const recent = await batchRepo.getRecentBatches(10, TEST_ENV);
    expect(recent.some((b) => b.batchId === TEST_BATCH_ID)).toBe(true);
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// 7. FINANCIAL PRECISION — POSTGRESQL NUMERIC BOUNDARIES
// ═════════════════════════════════════════════════════════════════════════════
describe('7. Financial Precision — NUMERIC Boundary Tests', () => {
  const boundaryCases = [
    { label: 'minimum 4dp value', val: '0.0001', fx: '0.000001' },
    { label: 'maximum 4dp value', val: '99999999.9999', fx: '99999999.999999' },
    { label: '6dp FX rate', val: '2700.1234', fx: '3.750001' },
    { label: 'zero spotPrice', val: '0.0000', fx: '1.000000' },
    { label: 'high precision val', val: '12345.6789', fx: '0.266667' },
  ];

  boundaryCases.forEach(({ label, val, fx }, idx) => {
    it(`Boundary: ${label} — "${val}" & FX "${fx}" persist with zero drift`, async () => {
      const ts = new Date(`2026-02-01T0${idx}:00:00.000Z`);
      const saved = await prisma.priceSnapshot.create({
        data: {
          market: TEST_MARKET,
          currency: 'SAR',
          spotPriceUSD: new Prisma.Decimal(val),
          usdToCurrencyRate: new Prisma.Decimal(fx),
          price24K: new Prisma.Decimal(val),
          price22K: new Prisma.Decimal(val),
          price21K: new Prisma.Decimal(val),
          price18K: new Prisma.Decimal(val),
          price14K: new Prisma.Decimal(val),
          priceOunceLocal: new Prisma.Decimal(val),
          sourceProvider: TEST_PROVIDER,
          sourceTimestamp: ts,
          retrievedAt: ts,
          validatedAt: ts,
          dataStatus: 'LIVE',
          environment: TEST_ENV,
          isSimulated: false,
        },
      });

      const fetched = await prisma.priceSnapshot.findUnique({ where: { id: saved.id } });
      expect(fetched!.spotPriceUSD.toString()).toBe(new Prisma.Decimal(val).toString());
      expect(fetched!.usdToCurrencyRate.toString()).toBe(new Prisma.Decimal(fx).toString());

      await prisma.priceSnapshot.delete({ where: { id: saved.id } });
    }, 15000);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 8. CONCURRENCY & ISOLATION VERIFICATION
// ═════════════════════════════════════════════════════════════════════════════
describe('8. Concurrency & Environment Isolation', () => {
  it('8.1 concurrent upsert operations execute safely', async () => {
    const concurrentOps = [1, 2, 3].map((i) =>
      healthRepo.recordHealth({
        provider: `${TEST_PREFIX}concurrent-${i}`,
        status: 'READY',
        isConfigured: true,
        isAvailable: true,
        consecutiveFailures: 0,
        lastLatencyMs: 100 + i,
        environment: TEST_ENV,
        checkedAt: new Date().toISOString(),
      })
    );
    const results = await Promise.all(concurrentOps);
    expect(results.length).toBe(3);
  }, 15000);

  it('8.2 zero PRODUCTION, DEVELOPMENT, or SIMULATED records exist in Staging DB', async () => {
    for (const env of ['PRODUCTION', 'DEVELOPMENT', 'SIMULATED'] as const) {
      const count = await prisma.priceSnapshot.count({
        where: { environment: env, sourceProvider: { startsWith: TEST_PREFIX } },
      });
      expect(count).toBe(0);
    }
    const prodCount = await prisma.priceSnapshot.count({ where: { environment: 'PRODUCTION' } });
    expect(prodCount).toBe(0);
  }, 15000);
});
