import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';

describe('In-Memory Cache Adapter Suite', () => {
  let cache: InMemoryCacheAdapter;

  beforeEach(() => {
    cache = new InMemoryCacheAdapter();
  });

  it('should set and get values within TTL', async () => {
    await cache.set('gold:spot:xau', 2700.5, 60);
    const value = await cache.get<number>('gold:spot:xau');
    expect(value).toBe(2700.5);
    expect(await cache.has('gold:spot:xau')).toBe(true);
  });

  it('should return null for non-existent key', async () => {
    const value = await cache.get('non-existent');
    expect(value).toBeNull();
    expect(await cache.has('non-existent')).toBe(false);
  });

  it('should delete keys successfully', async () => {
    await cache.set('temp:key', 'hello', 60);
    expect(await cache.delete('temp:key')).toBe(true);
    expect(await cache.get('temp:key')).toBeNull();
  });

  it('should expire keys after TTL passes', async () => {
    // TTL of 0.05 seconds (50ms)
    await cache.set('fast:expire', 'expired-soon', 0.05);
    expect(await cache.get('fast:expire')).toBe('expired-soon');

    // Wait 60ms
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(await cache.get('fast:expire')).toBeNull();
  });

  it('should clear all keys', async () => {
    await cache.set('k1', 'v1', 60);
    await cache.set('k2', 'v2', 60);
    expect(cache.size).toBe(2);

    await cache.clear();
    expect(cache.size).toBe(0);
    expect(await cache.get('k1')).toBeNull();
  });
});
