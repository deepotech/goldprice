/**
 * In-Memory Cache Adapter (Task 6)
 * Node.js Process Scope Cache Adapter with TTL, single-flight request coalescing,
 * metadata tracking, and stale fallback retrieval.
 *
 * NOTE: In-memory cache is bound to the local Node.js process and is NOT shared
 * across distributed serverless executions (e.g. Vercel Serverless Functions).
 */

import {
  ISharedCacheAdapter,
  CacheEntry,
  CacheValueWithMetadata,
  CacheEntryMetadata,
} from './types';

export class InMemoryCacheAdapter implements ISharedCacheAdapter {
  readonly backendType = 'IN_MEMORY' as const;
  private store = new Map<string, CacheEntry<unknown>>();
  private inFlightRequests = new Map<string, Promise<unknown>>();

  async get<T>(key: string): Promise<T | null> {
    const item = await this.getWithMetadata<T>(key);
    return item ? item.value : null;
  }

  async getWithMetadata<T>(key: string): Promise<CacheValueWithMetadata<T> | null> {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;

    const now = Date.now();
    const isStale = now > entry.expiresAt;

    if (isStale) {
      // Lazy eviction on standard read
      return null;
    }

    entry.hits++;
    const metadata: CacheEntryMetadata = {
      storedAt: entry.storedAt,
      expiresAt: entry.expiresAt,
      ttlSeconds: entry.ttlSeconds,
      isStale: false,
      hits: entry.hits,
    };

    return {
      value: entry.value,
      metadata,
    };
  }

  async getStale<T>(key: string): Promise<CacheValueWithMetadata<T> | null> {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;

    const now = Date.now();
    const isStale = now > entry.expiresAt;

    const metadata: CacheEntryMetadata = {
      storedAt: entry.storedAt,
      expiresAt: entry.expiresAt,
      ttlSeconds: entry.ttlSeconds,
      isStale,
      hits: entry.hits,
    };

    return {
      value: entry.value,
      metadata,
    };
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    const now = Date.now();
    const entry: CacheEntry<T> = {
      value,
      storedAt: now,
      expiresAt: now + ttlSeconds * 1000,
      ttlSeconds,
      hits: 0,
    };
    this.store.set(key, entry as CacheEntry<unknown>);
  }

  async delete(key: string): Promise<boolean> {
    return this.store.delete(key);
  }

  async clear(): Promise<void> {
    this.store.clear();
    this.inFlightRequests.clear();
  }

  async has(key: string): Promise<boolean> {
    const val = await this.get(key);
    return val !== null;
  }

  /**
   * Single-flight request coalescing pattern.
   * Ensures that simultaneous concurrent calls for the same key execute the fetcher exactly once.
   */
  async getOrFetch<T>(key: string, fetcher: () => Promise<T>, ttlSeconds: number): Promise<T> {
    // 1. Try cache hit
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    // 2. Check if a request for this key is already in flight
    const inFlight = this.inFlightRequests.get(key) as Promise<T> | undefined;
    if (inFlight) {
      return inFlight;
    }

    // 3. Initiate single-flight request
    const promise = (async () => {
      try {
        const result = await fetcher();
        await this.set(key, result, ttlSeconds);
        return result;
      } finally {
        this.inFlightRequests.delete(key);
      }
    })();

    this.inFlightRequests.set(key, promise as Promise<unknown>);
    return promise;
  }

  get size(): number {
    return this.store.size;
  }

  /**
   * Fixed-window atomic counter for local development & tests.
   * Enforces a bounded maxKeys limit (default 5000) to prevent unbounded memory growth.
   */
  async incrementWithWindow(
    key: string,
    windowSeconds: number,
    maxKeys: number = 5000
  ): Promise<{ count: number; ttlSeconds: number }> {
    const now = Date.now();
    const existing = this.store.get(key) as CacheEntry<number> | undefined;
    if (!existing || now > existing.expiresAt) {
      if (this.store.size >= maxKeys) {
        for (const [k, v] of this.store.entries()) {
          if (now > v.expiresAt) {
            this.store.delete(k);
          }
          if (this.store.size < maxKeys) break;
        }
        if (this.store.size >= maxKeys) {
          const oldestKey = this.store.keys().next().value;
          if (oldestKey !== undefined) {
            this.store.delete(oldestKey);
          }
        }
      }

      const expiresAt = now + windowSeconds * 1000;
      this.store.set(key, {
        value: 1,
        storedAt: now,
        expiresAt,
        ttlSeconds: windowSeconds,
        hits: 0,
      });
      return { count: 1, ttlSeconds: windowSeconds };
    }

    const nextCount = existing.value + 1;
    existing.value = nextCount;
    const remainingSec = Math.max(1, Math.ceil((existing.expiresAt - now) / 1000));
    return { count: nextCount, ttlSeconds: remainingSec };
  }

  /**
   * Ownership-tagged lock for local development & tests.
   */
  async acquireLock(key: string, ownerToken: string, ttlSeconds: number): Promise<boolean> {
    const now = Date.now();
    const existing = this.store.get(key) as CacheEntry<string> | undefined;
    if (existing && now <= existing.expiresAt) {
      return false;
    }
    this.store.set(key, {
      value: ownerToken,
      storedAt: now,
      expiresAt: now + ttlSeconds * 1000,
      ttlSeconds,
      hits: 0,
    });
    return true;
  }

  /**
   * Ownership-aware lock release: only deletes if ownerToken matches.
   */
  async releaseLock(key: string, ownerToken: string): Promise<boolean> {
    const existing = this.store.get(key) as CacheEntry<string> | undefined;
    if (!existing || existing.value !== ownerToken) {
      return false;
    }
    return this.store.delete(key);
  }
}

// Global singleton for process scope
export const defaultCache = new InMemoryCacheAdapter();
