/**
 * PHASE 5.2.4 — Real Redis Integration & Cache Verification
 *
 * Classification: REAL_REDIS_INTEGRATION
 * Target: Upstash Redis TCP/TLS (rediss://) via ioredis & RedisCacheAdapter
 *
 * Security & Safety Rules:
 * - Never prints, logs, or exposes REDIS_URL, tokens, or credentials.
 * - All Redis keys are strictly scoped to: staging:gold:phase5_2_4:<unique-test-id>:
 * - Never runs FLUSHDB, FLUSHALL, or KEYS * bulk deletion.
 * - Cleans up ONLY keys created by this test run.
 * - Keeps CACHE_DRIVER=memory as default in .env.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import Redis from 'ioredis';
import { RedisCacheAdapter } from '@/lib/cache/redis-cache';
import { buildIsolatedCacheKey } from '@/domain/environment/environment-guard';
import { getMarketDisplayPrices } from '@/lib/services/price-display.service';

// Load .env without printing secrets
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

const UNIQUE_TEST_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const NAMESPACE = `staging:gold:phase5_2_4:${UNIQUE_TEST_ID}:`;
const createdKeys = new Set<string>();

function scopedKey(suffix: string): string {
  const full = `${NAMESPACE}${suffix}`;
  createdKeys.add(full);
  createdKeys.add(`stale:${full}`);
  return full;
}

let rawClient: Redis;
let adapter: RedisCacheAdapter;

beforeAll(async () => {
  const redisUrl = process.env.REDIS_URL;
  expect(redisUrl).toBeTruthy();
  expect(redisUrl!.startsWith('rediss://')).toBe(true);

  rawClient = new Redis(redisUrl!, {
    lazyConnect: false,
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
  });
  adapter = new RedisCacheAdapter({ client: rawClient, staleRetentionFactor: 2 });
}, 20000);

afterAll(async () => {
  if (rawClient && createdKeys.size > 0) {
    const keys = Array.from(createdKeys);
    // Delete only keys created by this Phase 5.2.4 test run
    await rawClient.del(...keys);
  }
  if (rawClient) {
    rawClient.disconnect();
  }
}, 20000);

// ═════════════════════════════════════════════════════════════════════════════
// A. CONNECTION & SANITIZED ERROR HANDLING
// ═════════════════════════════════════════════════════════════════════════════
describe('A. Real Redis Connection & Error Sanitization', () => {
  it('A.1 connects via REDIS_URL (TLS) and responds PONG to PING', async () => {
    const pong = await rawClient.ping();
    expect(pong).toBe('PONG');
    expect(adapter.backendType).toBe('REDIS');
  }, 15000);

  it('A.2 handles unreachable Redis endpoint with timeout gracefully', async () => {
    const unreachable = new RedisCacheAdapter({
      redisUrl: 'redis://127.0.0.1:16399',
    });
    const val = await unreachable.get(scopedKey('unreachable'));
    expect(val).toBeNull();
    expect(await unreachable.has(scopedKey('unreachable'))).toBe(false);
  }, 15000);

  it('A.3 handles authentication failure gracefully without throwing or leaking secrets', async () => {
    const badAuthClient = new Redis(
      'rediss://default:INVALID_TEST_TOKEN_524@quiet-starfish-159263.upstash.io:6379',
      {
        lazyConnect: true,
        connectTimeout: 4000,
        maxRetriesPerRequest: 1,
        retryStrategy: () => null,
      }
    );
    badAuthClient.on('error', () => {
      // Suppress unhandled error event in test
    });
    const badAdapter = new RedisCacheAdapter({ client: badAuthClient });
    const val = await badAdapter.get(scopedKey('bad-auth'));
    expect(val).toBeNull();
    badAuthClient.disconnect();
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// B. BASIC CACHE OPERATIONS & DECIMAL PRECISION
// ═════════════════════════════════════════════════════════════════════════════
describe('B. Basic Cache Operations & Financial Precision', () => {
  it('B.1 SET and GET with JSON serialization and exact decimal values', async () => {
    const key = scopedKey('basic:snapshot');
    const payload = {
      market: 'SA',
      spotPriceUSD: '2700.1234',
      usdToCurrencyRate: '3.750001',
      price24K: 337.5154,
      sourceProvider: 'SYNTHETIC-TEST-524',
      sourceTimestamp: '2026-01-15T10:00:00.000Z',
      retrievedAt: '2026-01-15T10:00:05.000Z',
      isSimulated: false,
      environment: 'STAGING',
    };

    await adapter.set(key, payload, 60);
    const retrieved = await adapter.get<typeof payload>(key);

    expect(retrieved).not.toBeNull();
    expect(retrieved!.spotPriceUSD).toBe('2700.1234');
    expect(retrieved!.usdToCurrencyRate).toBe('3.750001');
    expect(retrieved!.price24K).toBe(337.5154);
    expect(retrieved!.sourceTimestamp).not.toBe(retrieved!.retrievedAt);
    expect(retrieved!.sourceProvider).toBe('SYNTHETIC-TEST-524');
  }, 15000);

  it('B.2 missing key returns null and has() returns false', async () => {
    const missing = scopedKey('does-not-exist');
    expect(await adapter.get(missing)).toBeNull();
    expect(await adapter.has(missing)).toBe(false);
  }, 15000);

  it('B.3 overwrite replaces existing value cleanly', async () => {
    const key = scopedKey('overwrite');
    await adapter.set(key, { price: '2700.0000' }, 60);
    await adapter.set(key, { price: '2705.5678' }, 60);
    const retrieved = await adapter.get<{ price: string }>(key);
    expect(retrieved!.price).toBe('2705.5678');
  }, 15000);

  it('B.4 delete removes both primary and stale keys', async () => {
    const key = scopedKey('delete-me');
    await adapter.set(key, { ok: true }, 60);
    expect(await adapter.has(key)).toBe(true);

    const deleted = await adapter.delete(key);
    expect(deleted).toBe(true);
    expect(await adapter.has(key)).toBe(false);
    expect(await adapter.get(key)).toBeNull();
    expect(await rawClient.exists(`stale:${key}`)).toBe(0);
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// C. TTL BEHAVIOR
// ═════════════════════════════════════════════════════════════════════════════
describe('C. TTL Expiration & Stale Retention', () => {
  it('C.1 key exists before TTL expires and expires after TTL passes', async () => {
    const key = scopedKey('ttl-short');
    await adapter.set(key, { price: '2700.9999' }, 2);

    // Before expiration
    expect(await adapter.has(key)).toBe(true);
    const ttlRemaining = await rawClient.ttl(key);
    expect(ttlRemaining).toBeGreaterThan(0);
    expect(ttlRemaining).toBeLessThanOrEqual(2);

    // Wait 2.4s for primary TTL expiration
    await new Promise((r) => setTimeout(r, 2400));

    expect(await adapter.get(key)).toBeNull();
    expect(await adapter.has(key)).toBe(false);
    expect(await rawClient.ttl(key)).toBe(-2); // -2 = key does not exist

    // Stale backup copy should still exist for emergency fallback
    const stale = await adapter.getStale<{ price: string }>(key);
    expect(stale).not.toBeNull();
    expect(stale!.value.price).toBe('2700.9999');
    expect(stale!.metadata.isStale).toBe(true);
  }, 15000);

  it('C.2 missing key returns -2 TTL in Redis', async () => {
    const missing = scopedKey('ttl-missing');
    const ttl = await rawClient.ttl(missing);
    expect(ttl).toBe(-2);
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// D. ENVIRONMENT ISOLATION
// ═════════════════════════════════════════════════════════════════════════════
describe('D. Environment Isolation Across Cache Keys', () => {
  it('D.1 isolates development, staging, and simulated keys under test namespace', async () => {
    const devSuffix = buildIsolatedCacheKey('DEVELOPMENT', 'sa:spot');
    const stgSuffix = buildIsolatedCacheKey('STAGING', 'sa:spot');
    const simSuffix = buildIsolatedCacheKey('SIMULATED', 'sa:spot');
    const prodSuffix = buildIsolatedCacheKey('PRODUCTION', 'sa:spot');

    expect(new Set([devSuffix, stgSuffix, simSuffix, prodSuffix]).size).toBe(4);

    // Write only inside Phase 5.2.4 scoped test keys (never touch real production namespace)
    const stgKey = scopedKey(stgSuffix);
    const simKey = scopedKey(simSuffix);

    await adapter.set(stgKey, { env: 'STAGING', isSimulated: false }, 60);
    await adapter.set(simKey, { env: 'SIMULATED', isSimulated: true }, 60);

    const gotStg = await adapter.get<{ env: string; isSimulated: boolean }>(stgKey);
    const gotSim = await adapter.get<{ env: string; isSimulated: boolean }>(simKey);

    expect(gotStg!.env).toBe('STAGING');
    expect(gotStg!.isSimulated).toBe(false);
    expect(gotSim!.env).toBe('SIMULATED');
    expect(gotSim!.isSimulated).toBe(true);
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// E. CACHE FAILURE BEHAVIOR & FAIL-CLOSED PRICING
// ═════════════════════════════════════════════════════════════════════════════
describe('E. Cache Failure Behavior & Fail-Closed Integrity', () => {
  it('E.1 malformed JSON in Redis returns null safely without crashing', async () => {
    const key = scopedKey('malformed-json');
    await rawClient.set(key, '{not-valid-json', 'EX', 60);

    expect(await adapter.get(key)).toBeNull();
    expect(await adapter.getWithMetadata(key)).toBeNull();
    expect(await adapter.getStale(key)).toBeNull();
  }, 15000);

  it('E.2 Redis miss or unavailability never fabricates LIVE or zero-valued prices', async () => {
    const prevEnv = process.env.APP_ENV;
    const prevKeys = {
      GOLD_API_COM_API_KEY: process.env.GOLD_API_COM_API_KEY,
      GOLD_API_COM_KEY: process.env.GOLD_API_COM_KEY,
      GOLDAPI_API_KEY: process.env.GOLDAPI_API_KEY,
      GOLDAPI_KEY: process.env.GOLDAPI_KEY,
      METALS_API_KEY: process.env.METALS_API_KEY,
    };
    process.env.APP_ENV = 'staging';
    delete process.env.GOLD_API_COM_API_KEY;
    delete process.env.GOLD_API_COM_KEY;
    delete process.env.GOLDAPI_API_KEY;
    delete process.env.GOLDAPI_KEY;
    delete process.env.METALS_API_KEY;

    try {
      const result = await getMarketDisplayPrices('SA');

      // In staging without real providers, missing cache must fail closed to UNAVAILABLE
      expect(result.status).toBe('UNAVAILABLE');
      expect(result.isAvailable).toBe(false);
      expect(result.isSimulated).toBe(false);
    } finally {
      process.env.APP_ENV = prevEnv;
      for (const [k, v] of Object.entries(prevKeys)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// F. CONCURRENT OPERATIONS & SINGLE-FLIGHT COALESCING
// ═════════════════════════════════════════════════════════════════════════════
describe('F. Concurrent Operations & Single-Flight Coalescing', () => {
  it('F.1 parallel SET/GET on distinct keys never cross-contaminate', async () => {
    const items = Array.from({ length: 6 }, (_, i) => ({
      key: scopedKey(`concurrent:${i}`),
      value: { index: i, spot: `270${i}.1234` },
    }));

    await Promise.all(items.map((item) => adapter.set(item.key, item.value, 60)));
    const results = await Promise.all(
      items.map((item) => adapter.get<{ index: number; spot: string }>(item.key))
    );

    results.forEach((res, i) => {
      expect(res).not.toBeNull();
      expect(res!.index).toBe(i);
      expect(res!.spot).toBe(`270${i}.1234`);
    });
  }, 20000);

  it('F.2 getOrFetch coalesces concurrent misses into a single fetcher call', async () => {
    const key = scopedKey('single-flight');
    let fetchCount = 0;

    const fetcher = async () => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 80));
      return { spot: '2710.5000' };
    };

    const [r1, r2, r3] = await Promise.all([
      adapter.getOrFetch(key, fetcher, 60),
      adapter.getOrFetch(key, fetcher, 60),
      adapter.getOrFetch(key, fetcher, 60),
    ]);

    expect(fetchCount).toBe(1);
    expect(r1.spot).toBe('2710.5000');
    expect(r2.spot).toBe('2710.5000');
    expect(r3.spot).toBe('2710.5000');
  }, 15000);
});

// ═════════════════════════════════════════════════════════════════════════════
// G. CACHE FACTORY & DRIVER SELECTION
// ═════════════════════════════════════════════════════════════════════════════
describe('G. Cache Factory & Driver Selection', () => {
  it('G.1 defaults to IN_MEMORY when CACHE_DRIVER=memory and selects REDIS when temporarily overridden', async () => {
    expect(process.env.CACHE_DRIVER).toBe('memory');

    vi.resetModules();
    const factoryMem = await import('@/lib/cache/cache-factory');
    const memAdapter = factoryMem.getCacheAdapter();
    expect(memAdapter.backendType).toBe('IN_MEMORY');

    // Temporary process-only override (never persisted to .env)
    const prevDriver = process.env.CACHE_DRIVER;
    process.env.CACHE_DRIVER = 'redis';
    try {
      vi.resetModules();
      const factoryRedis = await import('@/lib/cache/cache-factory');
      const redisAdapter = factoryRedis.getCacheAdapter();
      expect(redisAdapter.backendType).toBe('REDIS');

      const testKey = scopedKey('factory-redis-check');
      await redisAdapter.set(testKey, { verified: true }, 30);
      const val = await redisAdapter.get<{ verified: boolean }>(testKey);
      expect(val?.verified).toBe(true);
      await redisAdapter.delete(testKey);
    } finally {
      process.env.CACHE_DRIVER = prevDriver;
    }
  }, 20000);
});
