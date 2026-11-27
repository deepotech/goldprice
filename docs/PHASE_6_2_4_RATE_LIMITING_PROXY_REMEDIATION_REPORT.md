# PHASE 6.2.4 — Rate Limiting & Trusted Proxy Final Remediation Report

**Project:** Gold Price Platform

**Date:** 2026-11-27

**Git Branch & HEAD:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9`)

**Status:** All 2 actionable findings from `docs/PHASE_6_2_3_INDEPENDENT_POST_REMEDIATION_AUDIT.md` resolved.

**Final Status: PASS**

---

## 1. Root Causes & Fixes

### Finding A — Per-Request `RateLimiter` Instantiation Breaks `DEGRADED_LOCAL`

**Root cause:**

`enforceApiRateLimit()` had a default parameter of `limiter: RateLimiter = new RateLimiter()`. This created a fresh `RateLimiter` instance for every HTTP call. Because `localFallback` is an instance-scoped `Map<string, LocalWindowEntry>`, each request saw an empty map when Redis was unavailable — the `DEGRADED_LOCAL` cap of 20 req/window was never accumulated across requests in the live API routes (`/api/prices/current`, `/api/prices/history`, `/api/prices/status`).

**Fix applied (`src/lib/security/rate-limiter.ts`):**

1. Added a module-level process-scoped singleton pattern:
   ```ts
   let defaultRateLimiterInstance: RateLimiter | null = null;

   export function getDefaultRateLimiter(): RateLimiter {
     if (!defaultRateLimiterInstance) {
       defaultRateLimiterInstance = new RateLimiter();
     }
     return defaultRateLimiterInstance;
   }

   export function resetDefaultRateLimiter(): void {
     if (defaultRateLimiterInstance) {
       defaultRateLimiterInstance.clearLocalFallback();
     }
     defaultRateLimiterInstance = null;
   }
   ```
2. Added `clearLocalFallback()` method to `RateLimiter` for test isolation.
3. Changed the default parameter of `enforceApiRateLimit()` from `new RateLimiter()` to `getDefaultRateLimiter()`:
   ```ts
   export async function enforceApiRateLimit(
     request: NextRequest,
     config: RateLimitConfig,
     limiter: RateLimiter = getDefaultRateLimiter()
   ): Promise<...>
   ```
4. Refactored `RateLimiter` constructor to use lazy getters (`private get cache()`, `private get maxInMemoryKeys()`) so the singleton can be constructed without immediately resolving `getCacheAdapter()` — the cache factory singleton is resolved on first use, maintaining correct initialization order.
5. Added explicit expired-entry deletion before re-inserting a new window for the same key (`if (existing) this.localFallback.delete(key)`) to prevent off-by-one in eviction counts.
6. Strengthened the module-level comment to document that in-memory fallback is per application instance and **not** globally shared across multiple Railway replicas.

---

### Finding B — Cloudflare Mode Fails Open Without `CLOUDFLARE_ORIGIN_SECRET`

**Root cause:**

The original `extractClientIdentifier()` cloudflare branch used:
```ts
const originSecret = options?.cloudflareOriginSecret ?? process.env.CLOUDFLARE_ORIGIN_SECRET?.trim();
if (originSecret) { /* validate */ }
// If originSecret is falsy (absent/empty), skip validation and trust cf-connecting-ip anyway
```
This allowed `TRUSTED_PROXY_PROVIDER=cloudflare` without `CLOUDFLARE_ORIGIN_SECRET` to trust `cf-connecting-ip` unconditionally.

**Fix applied (`src/lib/security/rate-limiter.ts`):**

1. **Fail closed** when `CLOUDFLARE_ORIGIN_SECRET` is absent or empty, using `crypto.createHash('sha256')` + `crypto.timingSafeEqual` for constant-time comparison (replacing the character-by-character XOR loop, which leaks length information):
   ```ts
   if (!originSecret) {
     recordMonitoringEvent('internal_auth_failure', 'warn', {
       code: 'CLOUDFLARE_ORIGIN_SECRET_MISSING',
       message: 'Cloudflare trusted proxy mode enabled without CLOUDFLARE_ORIGIN_SECRET; failing closed',
     });
     return 'untrusted-proxy-bucket';
   }
   ```
2. Replaced `constantTimeStringEqual(a, b)` (XOR loop, leaks length) with `constantTimeSecretEqual(a, b)` (SHA-256 digest + `crypto.timingSafeEqual`), which is constant-time for secrets of any length.
3. Added `!providedOriginSecret ||` guard so a missing `x-origin-verify` header also fails closed without attempting a comparison.
4. Added `TRUSTED_PROXY_HOPS` parse guard: `Number.isFinite(parsedHops) && parsedHops >= 1`, failing to `'untrusted-proxy-bucket'` on `NaN` or negative values.
5. Updated `.env.example` to document that `TRUSTED_PROXY_PROVIDER=cloudflare` requires `CLOUDFLARE_ORIGIN_SECRET` and must be paired with Cloudflare/Railway origin access restrictions.

---

## 2. Files Changed

| File | Change |
|---|---|
| `src/lib/security/rate-limiter.ts` | Module-level `getDefaultRateLimiter()` / `resetDefaultRateLimiter()` singleton; `clearLocalFallback()` on `RateLimiter`; Cloudflare fail-closed on absent secret; `constantTimeSecretEqual()` via `crypto.timingSafeEqual`; `TRUSTED_PROXY_HOPS` NaN guard; lazy cache getter. |
| `.env.example` | Added documentation note that `cloudflare` mode requires `CLOUDFLARE_ORIGIN_SECRET` and origin access restrictions. |
| `tests/phase6_2_4_rate_limiting_proxy_remediation.test.ts` | 24 new regression tests (created). |

---

## 3. Tests Added — `tests/phase6_2_4_rate_limiting_proxy_remediation.test.ts`

**24 tests in 4 groups:**

| Group | Tests |
|---|---|
| 1. Shared RateLimiter Singleton — DEGRADED_LOCAL across requests | `getDefaultRateLimiter()` returns same instance; `resetDefaultRateLimiter()` returns fresh instance; DEGRADED_LOCAL counters persist across 21 `enforceApiRateLimit()` calls blocking on 21st; window resets after expiry; separate route keys isolated; memory bounded under 25 unique keys with maxKeys=10; Redis recovery restores `REDIS` backend |
| 2. Cloudflare Mode — Fail-Closed Without Origin Secret | Absent `CLOUDFLARE_ORIGIN_SECRET`; empty `CLOUDFLARE_ORIGIN_SECRET`; missing `x-origin-verify` header; incorrect `x-origin-verify` value; valid verification trusts `cf-connecting-ip`; absent `x-origin-verify` on spoofed direct-to-origin; empty/malformed IP values after valid verify; secret never in monitoring events; 429 body does not expose secret |
| 3. Proxy Modes Regression | `none` mode ignores all forwarding headers; railway picks rightmost hop; non-numeric `TRUSTED_PROXY_HOPS` → `untrusted-proxy-bucket`; malformed XFF tokens → `untrusted-proxy-bucket`; `TRUSTED_PROXY_PROVIDER=none` is safe default |
| 4. `enforceApiRateLimit()` Integration | First request allowed with correct headers; repeated calls block after limit; `RateLimitConfigError` on invalid config |

### Test Results

| Suite | Command | Result |
|---|---|---|
| Phase 6.2.4 tests | `npx vitest run tests/phase6_2_4_rate_limiting_proxy_remediation.test.ts` | ✅ **Exit 0** — `1 file, 24/24 passed` |
| Phase 6.2 regression | `npx vitest run tests/phase6_2_production_readiness.test.ts` | ✅ **Exit 0** — `19/19 passed` |
| Full offline-safe suite | `npx vitest run --exclude "**/phase5_2_3*" --exclude "**/phase5_2_4*" --exclude "**/phase5_2_5*"` | ✅ **Exit 0** — `22/22 files, 313/313 passed` |
| TypeScript | `npm run typecheck` | ✅ **Exit 0** |
| ESLint | `npm run lint` | ✅ **Exit 0** (No warnings or errors) |
| Prisma Schema | `npx prisma validate` | ✅ **Exit 0** |
| Production Build | `npm run build` | ✅ **Exit 0** (22/22 pages built; all HTML routes `ƒ Dynamic`) |
| Git Diff Whitespace | `git diff --check` | ✅ **Exit 0** (zero whitespace errors) |

---

## 4. Browser Verification Status

**NOT PERFORMED — Playwright unavailable in this environment.**

`npx playwright --version` failed with `ENOTFOUND registry.npmjs.org` (no outbound network access in sandbox). Playwright is not installed as a project dependency (`package.json` has no `playwright` or `@playwright/test` entry).

No headless browser was used. HTTP-level and build-level verification confirms:
- All HTML routes render as `ƒ Dynamic` (server-rendered per request with fresh nonce)
- Production CSP `script-src` excludes `'unsafe-inline'` and `'unsafe-eval'`
- API routes carry `default-src 'none'` CSP
- Nonce is forwarded via `x-nonce` request header from middleware to `RootLayout`

**Remaining limitation:** Real browser execution (hydration success, CSP violation reporting, interactive component functionality) has not been verified in this phase and remains an open item requiring `next start` + Playwright or browser DevTools in a connected environment.

---

## 5. Existing Security Safeguard Verification

All pre-existing safeguards confirmed unchanged:

| Safeguard | Status |
|---|---|
| `marketClosed && forceFx=true` → FX only, 0 gold calls | ✅ Intact (test: `phase6_2_production_readiness.test.ts`, "respects weekend market closure") |
| Ownership-aware Redis Lua lock release | ✅ Intact (`redis-cache.ts:352-370`) |
| Recursive `sanitizeMonitoringFields()` / `sanitizeLogString()` | ✅ Intact (`logger.ts:83-130`) |
| `GoldApiComProvider.allowsPermanentStorage = false` | ✅ Intact (`gold-api-com.provider.ts:53`) |
| `ExchangeRateApiProvider.allowsPermanentStorage = false` | ✅ Intact (`exchangerate-api.provider.ts:37`) |
| `FrankfurterFxProvider.isConfigured = false` | ✅ Intact (`frankfurter.provider.ts:17`) |
| FX freshness: never `'LIVE'` | ✅ Intact (`fx-service.ts:40-61`) |
| No permanent historical writes | ✅ No new DB writes introduced |

---

## 6. Proxy Trust Assumptions & Remaining Limitations

### Cloudflare Mode
- **Application-level validation is not sufficient alone.** `x-origin-verify` matching via `crypto.timingSafeEqual` prevents IP spoofing from unauthenticated direct-to-origin requests *only if* the Cloudflare Origin Secret is kept confidential.
- Production must pair this with:
  1. A Cloudflare Transform Rule that adds `x-origin-verify: <CLOUDFLARE_ORIGIN_SECRET>` on all requests
  2. Railway private networking or Cloudflare Authenticated Origin Pulls to block requests that don't come through Cloudflare
- **Code alone cannot prevent direct-to-origin access** if the network path is publicly reachable.

### Railway / Reverse Proxy Mode
- `TRUSTED_PROXY_HOPS` must match the exact number of proxy hops in the deployment topology.
- In-memory fallback (`DEGRADED_LOCAL`) is per process — multiple Railway replicas each have an independent `localFallback` Map. Under multi-replica deployments without Redis, each replica enforces the 20 req/window cap independently.

### In-Memory Fallback Scaling
- `DEGRADED_LOCAL` and `IN_MEMORY` backends are process-local. Rate limits are not globally enforced across multiple Railway replicas when Redis is unavailable.
- This is documented in both the source code comment and `.env.example`.

---

## 7. Git Working-Tree State

- **Branch & HEAD:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903`
- **No commit, no push, no deployment performed.**

**Modified files (from baseline):**
```
 M .env.example
 M src/app/api/prices/current/route.ts
 M src/app/api/prices/history/route.ts
 M src/app/api/prices/status/route.ts
 M src/app/layout.tsx
 M src/lib/cache/in-memory-cache.ts
 M src/lib/cache/redis-cache.ts
```

**Untracked files added in this session (no source modifications):**
```
?? src/lib/security/rate-limiter.ts        (modified, untracked from baseline)
?? src/lib/monitoring/logger.ts            (modified, untracked from baseline)
?? src/domain/ingestion/cron-refresh.service.ts  (new)
?? src/app/api/cron/                       (new)
?? src/middleware.ts                       (new)
?? tests/phase6_2_production_readiness.test.ts   (new)
?? tests/phase6_2_4_rate_limiting_proxy_remediation.test.ts  (new — PHASE 6.2.4)
?? docs/PHASE_6_2_1_INDEPENDENT_SECURITY_AUDIT.md
?? docs/PHASE_6_2_2_SECURITY_REMEDIATION_REPORT.md
?? docs/PHASE_6_2_3_INDEPENDENT_POST_REMEDIATION_AUDIT.md
?? docs/PHASE_6_2_4_RATE_LIMITING_PROXY_REMEDIATION_REPORT.md  (this report)
?? .github/
```
