import Redis, { Redis as RedisClient } from 'ioredis';
import {
  ISharedCacheAdapter,
  CacheValueWithMetadata,
  CacheEntryMetadata,
  CacheEntry,
} from './types';

export interface RedisCacheOptions {
  redisUrl?: string;
  client?: RedisClient;
  staleRetentionFactor?: number; // How long to retain stale values (e.g. 10x TTL, default: 10)
  namespace?: string; // Optional owned namespace enabling scoped clear()
}

const VALID_NAMESPACE_RE = /^[a-zA-Z0-9._:-]+$/;

export function validateCacheNamespace(namespace: string): string {
  if (typeof namespace !== 'string') {
    throw new Error('INVALID_CACHE_NAMESPACE: Namespace must be a non-empty string.');
  }
  const trimmed = namespace.trim();
  if (!trimmed) {
    throw new Error('INVALID_CACHE_NAMESPACE: Namespace cannot be empty.');
  }
  if (trimmed.includes('*') || trimmed.includes('?') || trimmed.includes('[') || trimmed.includes(']')) {
    throw new Error('INVALID_CACHE_NAMESPACE: Wildcard characters are not permitted in namespace.');
  }
  if (!VALID_NAMESPACE_RE.test(trimmed)) {
    throw new Error('INVALID_CACHE_NAMESPACE: Namespace contains invalid characters.');
  }
  const alnumCount = trimmed.replace(/[^a-zA-Z0-9]/g, '').length;
  if (alnumCount < 2) {
    throw new Error('INVALID_CACHE_NAMESPACE: Namespace is too broad or lacks identifier characters.');
  }
  return trimmed.endsWith(':') ? trimmed : `${trimmed}:`;
}

export class RedisCacheAdapter implements ISharedCacheAdapter {
  readonly backendType = 'REDIS' as const;
  private client: RedisClient | null = null;
  private inFlightRequests = new Map<string, Promise<unknown>>();
  private staleRetentionFactor: number;
  private isConnected = false;
  private ownedNamespace: string | null = null;

  constructor(options?: RedisCacheOptions) {
    this.staleRetentionFactor = options?.staleRetentionFactor ?? 10;
    if (options?.namespace !== undefined) {
      this.ownedNamespace = validateCacheNamespace(options.namespace);
    }

    if (options?.client) {
      this.client = options.client;
      this.isConnected = true;
    } else {
      const url = options?.redisUrl || process.env.REDIS_URL;
      if (url && url.trim().length > 0 && !url.includes('placeholder')) {
        try {
          this.client = new Redis(url, {
            lazyConnect: true,
            maxRetriesPerRequest: 2,
            connectTimeout: 3000,
            retryStrategy: (times) => (times > 3 ? null : Math.min(times * 100, 1000)),
          });

          this.client.on('connect', () => {
            this.isConnected = true;
          });
          this.client.on('error', () => {
            this.isConnected = false;
          });
        } catch {
          this.client = null;
          this.isConnected = false;
        }
      }
    }
  }

  private async getClient(): Promise<RedisClient | null> {
    if (!this.client) return null;
    if (!this.isConnected && this.client.status === 'wait') {
      try {
        await this.client.connect();
        this.isConnected = true;
      } catch {
        this.isConnected = false;
        return null;
      }
    }
    return this.client;
  }

  async get<T>(key: string): Promise<T | null> {
    const item = await this.getWithMetadata<T>(key);
    return item ? item.value : null;
  }

  async getWithMetadata<T>(key: string): Promise<CacheValueWithMetadata<T> | null> {
    const client = await this.getClient();
    if (!client) return null;

    try {
      const raw = await client.get(key);
      if (!raw) return null;

      const entry = JSON.parse(raw) as CacheEntry<T>;
      const now = Date.now();
      const isStale = now > entry.expiresAt;

      if (isStale) {
        return null;
      }

      // Increment hit count asynchronously without blocking
      entry.hits = (entry.hits || 0) + 1;
      client.set(key, JSON.stringify(entry), 'KEEPTTL').catch(() => {});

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
    } catch {
      return null;
    }
  }

  async getStale<T>(key: string): Promise<CacheValueWithMetadata<T> | null> {
    const client = await this.getClient();
    if (!client) return null;

    try {
      // Check stale copy if primary has expired
      const staleKey = `stale:${key}`;
      const raw = (await client.get(key)) || (await client.get(staleKey));
      if (!raw) return null;

      const entry = JSON.parse(raw) as CacheEntry<T>;
      const now = Date.now();
      const isStale = now > entry.expiresAt;

      const metadata: CacheEntryMetadata = {
        storedAt: entry.storedAt,
        expiresAt: entry.expiresAt,
        ttlSeconds: entry.ttlSeconds,
        isStale,
        hits: entry.hits || 0,
      };

      return {
        value: entry.value,
        metadata,
      };
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    const client = await this.getClient();
    if (!client) return;

    try {
      const now = Date.now();
      const entry: CacheEntry<T> = {
        value,
        storedAt: now,
        expiresAt: now + ttlSeconds * 1000,
        ttlSeconds,
        hits: 0,
      };

      const serialized = JSON.stringify(entry);

      // Primary entry with exact TTL
      await client.set(key, serialized, 'EX', ttlSeconds);

      // Backup stale entry with extended retention for disaster recovery
      const staleKey = `stale:${key}`;
      const staleTtl = Math.max(ttlSeconds * this.staleRetentionFactor, 3600);
      await client.set(staleKey, serialized, 'EX', staleTtl);
    } catch {
      // Silent error handling for cache writes prevents crashing critical business operations
    }
  }

  async delete(key: string): Promise<boolean> {
    const client = await this.getClient();
    if (!client) return false;

    try {
      const count = await client.del(key, `stale:${key}`);
      return count > 0;
    } catch {
      return false;
    }
  }

  private async scanAndDeletePattern(client: RedisClient, pattern: string): Promise<number> {
    let cursor = '0';
    let deletedCount = 0;
    const batchSize = 100;

    do {
      const [nextCursor, keys] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', batchSize);
      cursor = nextCursor;

      if (keys.length > 0) {
        for (let i = 0; i < keys.length; i += batchSize) {
          const chunk = keys.slice(i, i + batchSize);
          deletedCount += await client.del(...chunk);
        }
      }
    } while (cursor !== '0');

    return deletedCount;
  }

  /**
   * Deletes only primary and stale keys within an explicitly validated namespace.
   * Uses cursor-based SCAN + batched DEL; never executes KEYS, FLUSHDB, or FLUSHALL.
   */
  async clearNamespace(namespace: string): Promise<number> {
    const prefix = validateCacheNamespace(namespace);
    const client = await this.getClient();
    if (!client) return 0;

    const primaryDeleted = await this.scanAndDeletePattern(client, `${prefix}*`);
    const staleDeleted = await this.scanAndDeletePattern(client, `stale:${prefix}*`);

    for (const key of this.inFlightRequests.keys()) {
      if (key.startsWith(prefix)) {
        this.inFlightRequests.delete(key);
      }
    }

    return primaryDeleted + staleDeleted;
  }

  /**
   * Scoped clear: delegates to clearNamespace when an owned namespace was configured.
   * Refuses database-wide clearing on shared Redis instances.
   */
  async clear(): Promise<void> {
    if (!this.ownedNamespace) {
      throw new Error(
        'UNSAFE_REDIS_CLEAR_DISABLED: Generic clear() is disabled on shared Redis without a validated owned namespace. Use clearNamespace(namespace) instead.'
      );
    }
    await this.clearNamespace(this.ownedNamespace);
  }

  async has(key: string): Promise<boolean> {
    const client = await this.getClient();
    if (!client) return false;

    try {
      const exists = await client.exists(key);
      return exists === 1;
    } catch {
      return false;
    }
  }

  async getOrFetch<T>(key: string, fetcher: () => Promise<T>, ttlSeconds: number): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    const inFlight = this.inFlightRequests.get(key) as Promise<T> | undefined;
    if (inFlight) {
      return inFlight;
    }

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

  /**
   * Atomically increments a counter within a fixed window (for distributed rate limiting).
   * Returns null if Redis is unavailable so callers can degrade gracefully.
   */
  async incrementWithWindow(
    key: string,
    windowSeconds: number
  ): Promise<{ count: number; ttlSeconds: number } | null> {
    const client = await this.getClient();
    if (!client) return null;

    const luaScript = `
      local current = redis.call("INCR", KEYS[1])
      if current == 1 then
        redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
      end
      local ttl = redis.call("TTL", KEYS[1])
      return { current, ttl }
    `;

    try {
      const result = (await client.eval(luaScript, 1, key, String(windowSeconds))) as [number, number];
      const count = Number(result?.[0] ?? 1);
      const ttl = Number(result?.[1] ?? windowSeconds);
      return {
        count,
        ttlSeconds: ttl > 0 ? ttl : windowSeconds,
      };
    } catch {
      return null;
    }
  }

  /**
   * Acquires an ownership-tagged distributed lock using SET NX EX.
   * Returns true if acquired, false if held by another owner or Redis is unavailable.
   */
  async acquireLock(key: string, ownerToken: string, ttlSeconds: number): Promise<boolean> {
    const client = await this.getClient();
    if (!client) return false;

    try {
      const result = await client.set(key, ownerToken, 'EX', ttlSeconds, 'NX');
      return result === 'OK';
    } catch {
      return false;
    }
  }

  /**
   * Releases a distributed lock ONLY if the stored value matches ownerToken.
   * Uses atomic Lua compare-and-delete so one execution cannot release another's lock.
   */
  async releaseLock(key: string, ownerToken: string): Promise<boolean> {
    const client = await this.getClient();
    if (!client) return false;

    const luaScript = `
      if redis.call("GET", KEYS[1]) == ARGV[1] then
        return redis.call("DEL", KEYS[1])
      else
        return 0
      end
    `;

    try {
      const deleted = await client.eval(luaScript, 1, key, ownerToken);
      return Number(deleted) === 1;
    } catch {
      return false;
    }
  }
}
