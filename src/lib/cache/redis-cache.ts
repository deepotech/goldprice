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
}

export class RedisCacheAdapter implements ISharedCacheAdapter {
  readonly backendType = 'REDIS' as const;
  private client: RedisClient | null = null;
  private inFlightRequests = new Map<string, Promise<unknown>>();
  private staleRetentionFactor: number;
  private isConnected = false;

  constructor(options?: RedisCacheOptions) {
    this.staleRetentionFactor = options?.staleRetentionFactor ?? 10;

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

  async clear(): Promise<void> {
    const client = await this.getClient();
    if (!client) return;

    try {
      await client.flushdb();
      this.inFlightRequests.clear();
    } catch {
      // Ignore
    }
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
}
