/**
 * In-Memory Cache Adapter (Node.js Process Scope)
 * Suitable for local development and single-instance deployments.
 * NOTE: This is NOT shared across distributed serverless functions.
 */

import { ICacheAdapter, CacheEntry } from './types';

export class InMemoryCacheAdapter implements ICacheAdapter {
  private store = new Map<string, CacheEntry<unknown>>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;

    // Check expiration
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }

    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    const now = Date.now();
    const entry: CacheEntry<T> = {
      value,
      storedAt: now,
      expiresAt: now + ttlSeconds * 1000,
    };
    this.store.set(key, entry as CacheEntry<unknown>);
  }

  async delete(key: string): Promise<boolean> {
    return this.store.delete(key);
  }

  async clear(): Promise<void> {
    this.store.clear();
  }

  async has(key: string): Promise<boolean> {
    const val = await this.get(key);
    return val !== null;
  }

  /**
   * Internal size getter for testing
   */
  get size(): number {
    return this.store.size;
  }
}

// Global singleton for the current Node.js process
export const defaultCache = new InMemoryCacheAdapter();
