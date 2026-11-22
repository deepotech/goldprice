# Shared Cache Architecture — Gold Price Platform (Phase 3)

**Package:** `src/lib/cache/`  
**Interface:** `ISharedCacheAdapter` extends `ICacheAdapter`  
**Implementations:**
- In-Memory: `src/lib/cache/in-memory-cache.ts` (`backendType: 'IN_MEMORY'`)
- Redis: `src/lib/cache/redis-cache.ts` (`backendType: 'REDIS'`)
- Factory Selector: `src/lib/cache/cache-factory.ts`

---

## 1. Context & Serverless Cache Dilemma

In Phase 2, `InMemoryCacheAdapter` cached prices inside a single Node.js process heap. In serverless platforms (e.g. Vercel Serverless Functions, AWS Lambda), execution environments are ephemeral:
- Multiple concurrent serverless invocations do not share heap memory.
- Without a shared cache, each container independently fetches upstream APIs, causing rate limit exhaustion (HTTP 429) and excessive quota consumption.

Phase 3 introduces the **Shared Cache Abstraction** using `CACHE_DRIVER=redis|memory`.

---

## 2. Configuration & Driver Selection

```env
# Cache Configuration
CACHE_DRIVER=memory          # Options: 'memory' (local dev/test) | 'redis' (production)
REDIS_URL="redis://localhost:6379" # Redis connection URL (Upstash, AWS ElastiCache, Self-Hosted)
```

The factory `getCacheAdapter()` inspects `CACHE_DRIVER`:
- If `CACHE_DRIVER === 'redis'` and `REDIS_URL` is configured, it instantiates `RedisCacheAdapter`.
- Otherwise, it falls back to `defaultCache` (`InMemoryCacheAdapter`).

---

## 3. Core Capabilities Implemented

### A. Environment-Isolated Keys
Every cache write uses `buildIsolatedCacheKey(environment, rawKey)`:
- `production:gold:prices:sa`
- `simulated:gold:prices:sa`
This eliminates cross-environment cache contamination.

### B. Single-Flight Request Coalescing
Prevents cache stampedes (dog-piling): when 100 concurrent requests arrive for an expired key, only 1 request executes the upstream fetcher; the other 99 wait and share the resolved promise.

### C. Stale Disaster Recovery Fallback (`getStale()`)
When upstream providers experience outages, `getStale()` retrieves the expired price from cache with `isStale: true`. This allows the platform to continue serving emergency cached rates with `PROVIDER_ERROR` status rather than returning a 500 error to users.

---

## 4. Production Readiness & Limitations

- **Implemented & Unit Tested:** `RedisCacheAdapter` serialization, fallback handling, key formatting, and metadata management.
- **Unverified:** Live Redis cluster connection (requires a running Redis instance or paid cloud service; no paid infrastructure activated per strict rules).
