# Redis & Distributed Cache Integration Audit — Phase 3.1

**Audit Target:** `src/lib/cache/redis-cache.ts` & `src/lib/cache/cache-factory.ts`  
**Underlying Driver:** `ioredis` v6.0.0  
**Audit Status:** Code Architecture & Unit Verification Complete; Live Redis Connection **UNVERIFIED**  

---

## 1. Adapter Architecture & Implementation Details

The `RedisCacheAdapter` implements the `ISharedCacheAdapter` interface using `ioredis`.

### Core Architectural Features:

1. **Lazy Connection & Reconnect Policy:**
   - Initialized with `lazyConnect: true`, `maxRetriesPerRequest: 2`, `connectTimeout: 3000ms`.
   - Exponential retry strategy: `retryStrategy: (times) => (times > 3 ? null : Math.min(times * 100, 1000))`.
   - Event listeners listen for `connect` and `error` to toggle an internal `isConnected` flag.
2. **Graceful Degradation (Fail-Safe):**
   - If the Redis client cannot connect or throws a network error during read/write, methods return `null` (or fail silently on write) rather than crashing the application.
3. **Serialization & Deserialization:**
   - Objects are serialized with `JSON.stringify()` and deserialized via `JSON.parse()`.
   - Encapsulated in a `CacheEntry<T>` envelope containing:
     ```typescript
     interface CacheEntry<T> {
       value: T;
       storedAt: number;
       expiresAt: number;
       ttlSeconds: number;
       hits: number;
     }
     ```
   - *Limitation:* `JSON.parse()` returns plain JavaScript objects. Instances of custom classes, `Date` objects, or `Decimal` instances will deserialize as ISO strings or raw numbers.
4. **TTL & Dual-Key Stale Retention Strategy:**
   - When storing a key via `set(key, value, ttlSeconds)`:
     - Primary Key: `SET key serialized EX ttlSeconds` (active TTL).
     - Stale Key: `SET stale:key serialized EX max(ttlSeconds * staleRetentionFactor, 3600)`.
   - When a primary key expires or upstream providers fail, `getStale(key)` checks the `stale:${key}` backup, enabling emergency fallback during outages.
5. **Hit Tracking (Non-blocking):**
   - On a cache hit in `getWithMetadata(key)`, the hit counter is incremented asynchronously using `client.set(key, JSON.stringify(entry), 'KEEPTTL')`.
6. **Single-Flight Request Coalescing:**
   - Implemented in `getOrFetch<T>()` via an in-memory `Map<string, Promise<unknown>>` (`inFlightRequests`).
   - Ensures that concurrent calls within the same process share a single in-flight promise.
   - *Limitation:* Single-flight is currently **local to the process memory**, not a distributed lock across cluster instances (e.g. Redlock/SETNX).

---

## 2. Connection Protocol & Vendor Compatibility

| Connection Method | Wire Protocol | Supported by `RedisCacheAdapter`? | Technical Analysis |
|---|---|:---:|---|
| **Standard Redis TCP** | RESP / TCP | **YES** | Native support via `ioredis` (`redis://` and `rediss://`). |
| **Valkey TCP** | RESP2 / RESP3 | **YES** | Valkey is a fully wire-compatible drop-in replacement for Redis. `ioredis` connects transparently. |
| **Upstash Redis TCP** | RESP / TLS (Port 6379) | **YES** | Supported when configured with an Upstash standard Redis connection string (`rediss://default:...@...upstash.io:6379`). |
| **Upstash REST API** | HTTP / REST (`https://`) | ❌ **NO** | **UNSUPPORTED**. `ioredis` is a raw TCP/TLS socket driver and cannot communicate over Upstash's HTTP REST endpoints. Applications using serverless environments that require Upstash REST must use `@upstash/redis`, which is not implemented in this adapter. |

> [!WARNING]
> Do not attempt to use an Upstash REST URL (`https://...`) with `REDIS_URL`. It will cause `ioredis` connection parsing errors.

---

## 3. Environment Isolation & Cache Keys

- `RedisCacheAdapter` does not alter key prefixes on its own; it stores exactly the key provided to it.
- Environment isolation is guaranteed at the caller layer via `buildIsolatedCacheKey(environment, rawKey)` in `src/domain/environment/environment-guard.ts`.
- Generated keys follow the convention:
  - `production:gold:prices:sa`
  - `development:gold:prices:sa`
  - `simulated:gold:prices:sa`
- This ensures that test or simulation data can never overwrite production cache entries in a shared Redis cluster.

---

## 4. Live Infrastructure Integration Status: UNVERIFIED

| Verification Item | Target | Result | Notes |
|---|---|:---:|---|
| **Local Redis Port 6379** | `127.0.0.1:6379` | ❌ Inactive | No Redis or Valkey service running locally |
| **Real TCP Handshake** | Socket connection | ⚠️ **UNVERIFIED** | Live TCP socket could not be tested |
| **Redis TTL Expiration** | Eviction via Redis engine | ⚠️ **UNVERIFIED** | Verified only via in-memory timer tests |
| **Stale Fallback on Live Redis**| `stale:key` retention | ⚠️ **UNVERIFIED** | Verified only via in-memory mock tests |
| **Connection Disconnect/Reconnect**| Network interruption recovery | ⚠️ **UNVERIFIED** | Verified by code analysis of retryStrategy |

**Summary:** The Redis cache adapter code is well-structured, implements proper fallback semantics, and is verified by unit tests (`tests/cache_adapter.test.ts` and `tests/cache_concurrency.test.ts`). However, **it has not been connected to a live Redis or Valkey instance**.
