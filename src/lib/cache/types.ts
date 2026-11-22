/**
 * Cache Abstraction Contract
 * Decouples caching logic from specific storage backends (In-Memory, Redis, Memcached).
 */

export interface CacheEntry<T> {
  value: T;
  expiresAt: number; // Unix timestamp in ms
  storedAt: number;  // Unix timestamp in ms
}

export interface ICacheAdapter {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<boolean>;
  clear(): Promise<void>;
  has(key: string): Promise<boolean>;
}
