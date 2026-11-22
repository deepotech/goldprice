# Cache Implementation
**Phase:** 2  
**Last Updated:** 2026-11-22  
**Location:** `src/lib/cache/`

---

## 1. Architecture

The cache layer uses a **shared interface** (`ICacheAdapter`) with one production-ready implementation (`InMemoryCacheAdapter`) and a contract for future distributed adapters (`ISharedCacheAdapter`).

## 2. InMemoryCacheAdapter Features

| Feature | Implementation |
|---|---|
| TTL | Per-entry expiration in milliseconds |
| Lazy eviction | Expired entries removed on `get()` |
| Stale access | `getStale()` returns expired entries for emergency fallback |
| Metadata | `getWithMetadata()` returns `storedAt`, `expiresAt`, `ttlSeconds`, `isStale`, `hits` |
| Single-flight | `getOrFetch()` deduplicates concurrent callers — fetcher invoked exactly once per key |
| Clear | Clears both store and in-flight promise registry |

## 3. Single-Flight Request Coalescing (Cache Stampede Prevention)

```
10 concurrent requests for key "gold:prices:sa"
  → All check cache: miss
  → First caller registers in-flight promise
  → Callers 2-10 see existing in-flight promise and await it
  → Provider fetched exactly once
  → Cache populated
  → All 10 callers receive same result
```

This prevents the **thundering herd problem** when cache expires under load.

## 4. Important Limitations

> [!IMPORTANT]
> `InMemoryCacheAdapter` is bound to the Node.js **process**. On Vercel Serverless Functions, each function invocation may use a separate cold-started process with no shared memory. The cache will not persist or be shared across concurrent serverless invocations.

**Production solution options (for Phase 3):**
- Upstash Redis (Vercel-compatible serverless KV)
- Vercel KV (built-in Vercel Redis)
- External Redis cluster (Render, Railway, AWS ElastiCache)

The `ISharedCacheAdapter` interface defines the contract for any distributed backend.

## 5. Cache TTL Strategy

| Data type | TTL | Rationale |
|---|---|---|
| Live gold price | 60 seconds | Balances freshness vs. provider rate limits |
| Stale fallback | Retained indefinitely until cleared | Emergency outage support |
| Provider health status | Per-request | Always fresh, no caching |
