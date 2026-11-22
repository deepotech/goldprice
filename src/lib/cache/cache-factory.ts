import { ISharedCacheAdapter } from './types';
import { InMemoryCacheAdapter, defaultCache } from './in-memory-cache';
import { RedisCacheAdapter } from './redis-cache';

let activeCache: ISharedCacheAdapter | undefined;

export function getCacheAdapter(): ISharedCacheAdapter {
  if (activeCache) {
    return activeCache;
  }

  const driver = (process.env.CACHE_DRIVER || 'memory').toLowerCase();

  if (driver === 'redis' && process.env.REDIS_URL) {
    activeCache = new RedisCacheAdapter();
  } else {
    activeCache = defaultCache;
  }

  return activeCache;
}

export function setCacheAdapter(adapter: ISharedCacheAdapter): void {
  activeCache = adapter;
}
