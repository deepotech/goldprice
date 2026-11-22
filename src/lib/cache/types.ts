/**
 * Cache Abstraction Contract (Task 6)
 * Decouples caching logic from specific storage backends (In-Memory, Redis, KV).
 * Supports TTL, stale fallback, metadata introspection, and single-flight request coalescing.
 */

export interface CacheEntryMetadata {
  storedAt: number;   // Unix ms
  expiresAt: number;  // Unix ms
  ttlSeconds: number;
  isStale: boolean;
  hits: number;
}

export interface CacheValueWithMetadata<T> {
  value: T;
  metadata: CacheEntryMetadata;
}

export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  storedAt: number;
  ttlSeconds: number;
  hits: number;
}

export interface ICacheAdapter {
  /**
   * Returns cached value if present and not expired; otherwise null.
   */
  get<T>(key: string): Promise<T | null>;

  /**
   * Returns cached value with rich metadata (storedAt, expiresAt, age, hit count).
   */
  getWithMetadata<T>(key: string): Promise<CacheValueWithMetadata<T> | null>;

  /**
   * Returns stale/expired cached value if available (for emergency fallback during outages).
   */
  getStale<T>(key: string): Promise<CacheValueWithMetadata<T> | null>;

  /**
   * Stores a value with a specific TTL in seconds.
   */
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;

  /**
   * Deletes a specific key from cache.
   */
  delete(key: string): Promise<boolean>;

  /**
   * Clears all cached items.
   */
  clear(): Promise<void>;

  /**
   * Checks if key exists and is not expired.
   */
  has(key: string): Promise<boolean>;

  /**
   * Single-flight request coalescing:
   * Awaits existing in-flight promise if multiple concurrent calls request the same key,
   * preventing duplicate provider calls and cache stampede.
   */
  getOrFetch<T>(key: string, fetcher: () => Promise<T>, ttlSeconds: number): Promise<T>;
}

/**
 * Interface contract for distributed shared caches (e.g. Upstash Redis, AWS ElastiCache).
 */
export interface ISharedCacheAdapter extends ICacheAdapter {
  readonly backendType: 'IN_MEMORY' | 'REDIS' | 'UPSTASH_KV' | 'MEMCACHED';
}
