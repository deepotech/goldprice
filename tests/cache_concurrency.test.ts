import { describe, it, expect, beforeEach, vi } from 'vitest';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';

describe('Task 6 — Cache Infrastructure & Concurrency Suite', () => {
  let cache: InMemoryCacheAdapter;

  beforeEach(() => {
    cache = new InMemoryCacheAdapter();
  });

  it('stores and retrieves value with metadata within TTL', async () => {
    await cache.set('test:key', { price: 2700.5 }, 60);

    const result = await cache.getWithMetadata<{ price: number }>('test:key');
    expect(result).not.toBeNull();
    expect(result!.value.price).toBe(2700.5);
    expect(result!.metadata.isStale).toBe(false);
    expect(result!.metadata.ttlSeconds).toBe(60);
    expect(result!.metadata.hits).toBe(1);
  });

  it('expires value after TTL while retaining it in stale access', async () => {
    // 0.05 seconds = 50ms TTL
    await cache.set('expiring:key', 'quick_value', 0.05);

    // Immediate read: valid
    expect(await cache.get('expiring:key')).toBe('quick_value');

    // Wait 60ms for TTL expiration
    await new Promise((resolve) => setTimeout(resolve, 60));

    // Standard get: returns null
    expect(await cache.get('expiring:key')).toBeNull();

    // Stale get: returns stale value with isStale = true for emergency failover!
    const staleResult = await cache.getStale<string>('expiring:key');
    expect(staleResult).not.toBeNull();
    expect(staleResult!.value).toBe('quick_value');
    expect(staleResult!.metadata.isStale).toBe(true);
  });

  it('invalidates cache correctly via delete and clear', async () => {
    await cache.set('k1', 'v1', 60);
    await cache.set('k2', 'v2', 60);

    expect(await cache.delete('k1')).toBe(true);
    expect(await cache.get('k1')).toBeNull();
    expect(await cache.get('k2')).toBe('v2');

    await cache.clear();
    expect(await cache.get('k2')).toBeNull();
    expect(cache.size).toBe(0);
  });

  it('protects against thundering herd / duplicate concurrent requests (Single-Flight)', async () => {
    const fetcherSpy = vi.fn().mockImplementation(async () => {
      // Simulate 50ms network delay
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { spot: 2700.5, provider: 'GoldAPI' };
    });

    // Fire 10 simultaneous concurrent requests for the exact same key
    const concurrentCalls = Array.from({ length: 10 }).map(() =>
      cache.getOrFetch('gold:spot:single_flight', fetcherSpy, 60)
    );

    const results = await Promise.all(concurrentCalls);

    // All 10 requests should receive the exact same data
    for (const res of results as Array<{ spot: number; provider: string }>) {
      expect(res.spot).toBe(2700.5);
      expect(res.provider).toBe('GoldAPI');
    }

    // Crucial check: Fetcher was invoked EXACTLY ONCE despite 10 concurrent incoming callers!
    expect(fetcherSpy).toHaveBeenCalledTimes(1);
  });
});
