/**
 * PHASE 5.2.5 — Real Redis Scoped Clear & Safety Verification
 *
 * Classification: REAL_REDIS_INTEGRATION
 * Target: Upstash Redis TCP/TLS (rediss://)
 *
 * Proves:
 * 1. clearNamespace() deletes primary keys inside the requested namespace.
 * 2. clearNamespace() deletes associated stale: keys inside the requested namespace.
 * 3. Unrelated application-style keys remain untouched.
 * 4. Unrelated test sentinel keys remain untouched.
 * 5. Empty, wildcard, or invalid namespaces are rejected; generic clear() without owned namespace is disabled.
 * 6. flushdb() and flushall() are NEVER invoked.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import Redis from 'ioredis';
import { RedisCacheAdapter, validateCacheNamespace } from '@/lib/cache/redis-cache';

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
});

const UNIQUE_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TARGET_NS = `staging:gold:phase5_2_5:${UNIQUE_ID}:target:`;
const SENTINEL_NS = `staging:gold:phase5_2_5:${UNIQUE_ID}:sentinel:`;
const APP_STYLE_KEY = `staging:gold:phase5_2_5:${UNIQUE_ID}:unrelated_app:sa:spot`;

const allCreatedKeys = new Set<string>();
let rawClient: Redis;
let adapter: RedisCacheAdapter;

beforeAll(async () => {
  const redisUrl = process.env.REDIS_URL;
  expect(redisUrl).toBeTruthy();

  rawClient = new Redis(redisUrl!, {
    lazyConnect: false,
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
  });
  adapter = new RedisCacheAdapter({ client: rawClient, staleRetentionFactor: 2 });
}, 20000);

afterAll(async () => {
  if (rawClient && allCreatedKeys.size > 0) {
    await rawClient.del(...Array.from(allCreatedKeys));
  }
  if (rawClient) {
    rawClient.disconnect();
  }
}, 20000);

describe('PHASE 5.2.5 — Redis Scoped Clear Safety (REAL_REDIS_INTEGRATION)', () => {
  it('1. Rejects empty, whitespace, wildcard, and invalid namespaces', async () => {
    const invalidNamespaces = ['', '   ', '*', ':', '*:*', 'staging:*', 'staging:?', 'staging:[a]', 'a'];
    for (const bad of invalidNamespaces) {
      expect(() => validateCacheNamespace(bad)).toThrow('INVALID_CACHE_NAMESPACE');
      await expect(adapter.clearNamespace(bad)).rejects.toThrow('INVALID_CACHE_NAMESPACE');
    }

    // Generic clear() without owned namespace must be disabled
    await expect(adapter.clear()).rejects.toThrow('UNSAFE_REDIS_CLEAR_DISABLED');
  });

  it('2. Scoped clear deletes target primary + stale keys while preserving unrelated & sentinel keys, without flushdb/flushall', async () => {
    const flushdbSpy = vi.spyOn(rawClient, 'flushdb');
    const flushallSpy = vi.spyOn(rawClient, 'flushall');

    const targetKey1 = `${TARGET_NS}k1`;
    const targetKey2 = `${TARGET_NS}k2`;
    const sentinelKey = `${SENTINEL_NS}keep-me`;

    for (const k of [targetKey1, targetKey2, sentinelKey, APP_STYLE_KEY]) {
      allCreatedKeys.add(k);
      allCreatedKeys.add(`stale:${k}`);
    }

    await adapter.set(targetKey1, { v: 1 }, 60);
    await adapter.set(targetKey2, { v: 2 }, 60);
    await adapter.set(sentinelKey, { keep: true }, 60);
    await adapter.set(APP_STYLE_KEY, { unrelatedApp: true }, 60);

    // Verify all 4 primary + 4 stale keys exist before clear
    expect(await adapter.has(targetKey1)).toBe(true);
    expect(await rawClient.exists(`stale:${targetKey1}`)).toBe(1);
    expect(await adapter.has(targetKey2)).toBe(true);
    expect(await rawClient.exists(`stale:${targetKey2}`)).toBe(1);
    expect(await adapter.has(sentinelKey)).toBe(true);
    expect(await adapter.has(APP_STYLE_KEY)).toBe(true);

    // Execute namespace-scoped clear on TARGET_NS
    const deletedCount = await adapter.clearNamespace(TARGET_NS);
    expect(deletedCount).toBe(4); // 2 primary + 2 stale

    // Verify target primary + stale keys are deleted
    expect(await adapter.has(targetKey1)).toBe(false);
    expect(await rawClient.exists(`stale:${targetKey1}`)).toBe(0);
    expect(await adapter.has(targetKey2)).toBe(false);
    expect(await rawClient.exists(`stale:${targetKey2}`)).toBe(0);

    // Verify sentinel & unrelated application keys remain completely untouched
    expect(await adapter.get<{ keep: boolean }>(sentinelKey)).toEqual({ keep: true });
    expect(await rawClient.exists(`stale:${sentinelKey}`)).toBe(1);
    expect(await adapter.get<{ unrelatedApp: boolean }>(APP_STYLE_KEY)).toEqual({ unrelatedApp: true });
    expect(await rawClient.exists(`stale:${APP_STYLE_KEY}`)).toBe(1);

    // Verify flushdb / flushall were NEVER invoked
    expect(flushdbSpy).not.toHaveBeenCalled();
    expect(flushallSpy).not.toHaveBeenCalled();

    flushdbSpy.mockRestore();
    flushallSpy.mockRestore();
  }, 20000);

  it('3. Adapter configured with options.namespace delegates clear() safely to scoped deletion', async () => {
    const ownedNs = `staging:gold:phase5_2_5:${UNIQUE_ID}:owned:`;
    const ownedAdapter = new RedisCacheAdapter({
      client: rawClient,
      namespace: ownedNs,
      staleRetentionFactor: 2,
    });

    const ownedKey = `${ownedNs}item`;
    const sentinelKey = `${SENTINEL_NS}keep-me`;
    allCreatedKeys.add(ownedKey);
    allCreatedKeys.add(`stale:${ownedKey}`);

    await ownedAdapter.set(ownedKey, { owned: true }, 60);
    expect(await ownedAdapter.has(ownedKey)).toBe(true);

    const flushdbSpy = vi.spyOn(rawClient, 'flushdb');
    await ownedAdapter.clear();

    expect(await ownedAdapter.has(ownedKey)).toBe(false);
    expect(await rawClient.exists(`stale:${ownedKey}`)).toBe(0);
    // Sentinel from previous test is still intact
    expect(await adapter.get<{ keep: boolean }>(sentinelKey)).toEqual({ keep: true });
    expect(flushdbSpy).not.toHaveBeenCalled();

    flushdbSpy.mockRestore();
  }, 20000);
});
