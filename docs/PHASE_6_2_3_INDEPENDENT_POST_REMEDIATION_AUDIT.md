# PHASE 6.2.3 — Independent Post-Remediation Security Audit

**Project:** Gold Price Platform

**Date:** 2026-11-27

**Audit Mode:** Strictly Read-Only (no source code, tests, configs, `.env`, DB, Redis, or Git history modified)

**Git Branch & HEAD:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9`)

**Final Verdict:** **`REQUIRES FIXES`**

---

## Executive Summary

An independent, read-only audit of the PHASE 6.2.2 remediation changes verified that **3 of the 5 PHASE 6.2.1 findings are fully resolved** (cron `forceFx=true` market-closure isolation, recursive logger/secret redaction, and dynamic SSR nonce propagation at the HTTP/build level), while **2 areas remain `PARTIAL`**:

1. **Per-Request `RateLimiter` Instantiation Defeats `DEGRADED_LOCAL` Across Live API Routes (`src/lib/security/rate-limiter.ts:349`):** `enforceApiRateLimit()` defaults to `new RateLimiter()` on every call, and `/api/prices/current`, `/api/prices/history`, and `/api/prices/status` do not pass a shared instance. Because `localFallback` is an instance-scoped `Map`, each HTTP request gets an empty map when Redis is unavailable—meaning `DEGRADED_LOCAL` (`20` req/window) is never accumulated across requests in production API routes. (The unit test in `tests/phase6_2_production_readiness.test.ts:128` reused a single `RateLimiter` instance, masking this bug.)
2. **Optional `CLOUDFLARE_ORIGIN_SECRET` in `cloudflare` Mode (`src/lib/security/rate-limiter.ts:151-164`):** When `TRUSTED_PROXY_PROVIDER=cloudflare` and `CLOUDFLARE_ORIGIN_SECRET` is unset/empty, `cf-connecting-ip` is trusted without `x-origin-verify` validation, allowing direct-to-origin spoofing if origin firewalling is misconfigured.
3. **Browser Hydration & CSP Execution Unverified:** No headless/real browser test was executed in this audit; HTTP header/HTML inspection is **not** equivalent to real browser DOM hydration and CSP violation testing.

---

## Area-by-Area Summary

| # | Audit Area | Verdict | Summary |
|---|---|---|---|
| 1 | Trusted Proxy & Rate Limiting | **PARTIAL** | Proxy header rules & bounded `InMemoryCacheAdapter` work; `enforceApiRateLimit()` creates `new RateLimiter()` per request, breaking `DEGRADED_LOCAL` state persistence across live API requests, and `CLOUDFLARE_ORIGIN_SECRET` is optional in `cloudflare` mode. |
| 2 | CSP & Browser Hydration | **PARTIAL** | Cryptographic per-request nonce, dynamic `RootLayout` SSR (`ƒ`), no `unsafe-inline`/`unsafe-eval` in prod `script-src`, and strict API CSP verified; real browser hydration/CSP execution was not tested. |
| 3 | Cron & Market Closure | **PASS** | `marketClosed && forceFx` calls `FxService` only (`0` gold calls), `timingSafeEqual` auth intact, ownership-aware Redis Lua lock + `finally` release verified. |
| 4 | Logger & Secret Redaction | **PASS** | Recursive sanitization handles nested objects, arrays, `Error` instances, `WeakSet` circular refs, depth cap `8`, DB/Redis URLs, `Bearer`/`Basic`, `x-origin-verify`, and all configured provider/infra env secrets. |
| 5 | Regression & Test Quality | **PASS** | All 21 offline-safe test files (289 tests) and 19 Phase 6.2 tests pass; typecheck, lint, Prisma validate, build, and `git diff --check` all exit `0`. (Note: `DEGRADED_LOCAL` test masks the per-request `RateLimiter` issue.) |
| 6 | Data & Licensing Safeguards | **PASS** | `allowsPermanentStorage=false` for gold & FX, Frankfurter disabled, daily FX never labeled `LIVE`, no permanent historical writes introduced. |
| 7 | Git & Secret Inspection | **PASS** | Clean working-tree diff, no tracked `.env`/key files, zero `NEXT_PUBLIC_` secret exposure, `.env.example` contains only placeholders. |

---

## 1. Trusted Proxy and Rate Limiting — **PARTIAL**

**Inspected:** `src/lib/security/rate-limiter.ts`, `src/lib/cache/in-memory-cache.ts`, `src/lib/cache/redis-cache.ts`, `src/middleware.ts`, `src/app/api/prices/{current,history,status}/route.ts`.

### Verified Controls
- **`TRUSTED_PROXY_PROVIDER=none` (`rate-limiter.ts:145-195`):** Default mode ignores `cf-connecting-ip` and `x-forwarded-for`, using `request.ip` if valid or `'untrusted-proxy-bucket'`.
- **`x-origin-verify` Validation (`rate-limiter.ts:151-158`):** When `CLOUDFLARE_ORIGIN_SECRET` is set, compares `x-origin-verify` via `constantTimeStringEqual()` and falls back to `'untrusted-proxy-bucket'` on mismatch.
- **Railway / Reverse Proxy Hop Selection (`rate-limiter.ts:166-187`):** Reads `parts[Math.max(0, parts.length - hops)]` (rightmost `TRUSTED_PROXY_HOPS`-th IP), preventing leftmost client-header spoofing.
- **Malformed/Missing/Duplicated Headers (`rate-limiter.ts:128-131, 174-184`):** Validates tokens with `value.length <= 64` and `/^[a-fA-F0-9.:]+$/`; malformed or missing headers fall back to `'untrusted-proxy-bucket'`.
- **In-Memory Bounded Store (`in-memory-cache.ts:141-179`, `rate-limiter.ts:207-240`):** Both `InMemoryCacheAdapter.incrementWithWindow()` and `RateLimiter.checkBoundedLocal()` enforce `maxKeys` (default `5000`, configurable via `RATE_LIMIT_MAX_IN_MEMORY_KEYS`), evicting expired entries first and oldest entry if still at capacity.
- **Production Without Redis Warning (`rate-limiter.ts:293-298`):** Emits `PROD_IN_MEMORY_RATE_LIMIT` warning when `APP_ENV=production` runs without `RedisCacheAdapter`.

### Findings & Remaining Risks
1. **FAIL/GAP — `DEGRADED_LOCAL` State Lost Per Request in API Routes (`rate-limiter.ts:199, 349`):**
   - `enforceApiRateLimit(request, config, limiter = new RateLimiter())` instantiates a fresh `RateLimiter` whenever `limiter` is omitted—which is how `current/route.ts:15`, `history/route.ts:16`, and `status/route.ts:20` call it.
   - While `RedisCacheAdapter` and `InMemoryCacheAdapter` use the singleton from `getCacheAdapter()`, `localFallback` is a per-instance `Map` on `RateLimiter`. When Redis is unavailable (`DEGRADED_LOCAL`), every HTTP request gets a brand-new empty `localFallback` Map, so the `20`-request cap is never reached across requests.
   - *Fix Required:* Use a module-level singleton `RateLimiter` (or module-level `localFallback` Map) as the default in `enforceApiRateLimit()`.
2. **PARTIAL — `CLOUDFLARE_ORIGIN_SECRET` Optional in `cloudflare` Mode (`rate-limiter.ts:152-158`):**
   - If `TRUSTED_PROXY_PROVIDER=cloudflare` is set without `CLOUDFLARE_ORIGIN_SECRET`, `cf-connecting-ip` is trusted unconditionally, allowing direct-to-origin spoofing.
3. **Minor — `TRUSTED_PROXY_HOPS` Non-Numeric Parsing (`rate-limiter.ts:170`):**
   - `Number.parseInt(process.env.TRUSTED_PROXY_HOPS || '1', 10)` yields `NaN` for non-numeric strings, safely failing closed to `'untrusted-proxy-bucket'` rather than throwing, though an explicit `Number.isFinite` fallback to `1` is cleaner.
4. **Production Infrastructure Assumptions (Unverifiable Locally):**
   - Assumes Cloudflare Transform Rules inject `x-origin-verify` matching `CLOUDFLARE_ORIGIN_SECRET`, Railway/firewall blocks or isolates direct-to-origin traffic, `TRUSTED_PROXY_HOPS` matches the exact proxy chain depth, and single-instance vs. multi-replica deployments account for process-local fallback limits not being shared across replicas.

---

## 2. CSP and Browser Hydration — **PARTIAL**

**Inspected:** `src/app/layout.tsx`, `src/lib/security/headers.ts`, `src/middleware.ts`, `next.config.mjs`, `src/components/seo/JsonLd.tsx`.

### Verified Controls
- **Cryptographic Per-Request Nonce (`headers.ts:17-25`, `middleware.ts:8-9`):** Uses `crypto.getRandomValues(new Uint8Array(16))` base64-encoded per request.
- **Middleware ↔ SSR Synchronization (`middleware.ts:28-42`, `layout.tsx:32-41`):** `middleware.ts` forwards `x-nonce` and `Content-Security-Policy` on request headers; `RootLayout` is `async` and calls `await headers()`, opting all HTML routes into dynamic SSR (`ƒ`) so Next.js injects the matching nonce on inline hydration scripts.
- **No `unsafe-inline` / `unsafe-eval` in Production `script-src` (`headers.ts:47-69`):** Production HTML CSP uses `script-src 'self' 'nonce-<nonce>' 'strict-dynamic'`. (`style-src 'self' 'unsafe-inline'` remains for styling.)
- **API CSP (`headers.ts:71-73`):** `/api/*` routes receive `default-src 'none'; frame-ancestors 'none'; base-uri 'none'`.
- **JSON-LD Scripts (`JsonLd.tsx:15, 37, 64, 89`):** Uses `type="application/ld+json"` (non-executable JSON-LD data blocks).

### Findings & Remaining Risks
- **Browser Hydration & CSP Execution Not Tested (`UNKNOWN` / `PARTIAL`):** Browser testing was unavailable in this read-only sandbox audit. HTTP inspection and `next build` output (`ƒ Dynamic` across all HTML routes) are **not** equivalent to executing the production bundle in a real browser to verify zero hydration mismatches, zero console errors, zero CSP violations, and working client navigation/interactive calculators.
- **Dynamic Rendering Trade-off:** All HTML pages (`/`, `/about`, `/contact`, `/disclaimer`, `/methodology`, `/privacy`, `/sa/*`) are now rendered dynamically per request (`ƒ`), increasing server CPU per request and requiring that CDNs do not cache HTML responses with stale nonces.

---

## 3. Cron and Market Closure — **PASS**

**Inspected:** `src/domain/ingestion/cron-refresh.service.ts`, `src/app/api/cron/refresh/route.ts`, `src/lib/cache/redis-cache.ts`.

- **Closed Market + `forceFx=true` (`cron-refresh.service.ts:177-217`):** Calls `this.fxService.getRate(...)` directly and never invokes `PricingService` or any gold provider (`goldRefreshed: false`).
- **Closed Market + `forceFx=false` (`cron-refresh.service.ts:164-176`):** Skips all upstream gold and FX calls (`skipReason: 'MARKET_CLOSED'`).
- **Open Market (`cron-refresh.service.ts:218-263`):** Refreshes gold and FX via `this.pricingService.getCurrentPrices({ countryCode, bypassCache: true, environment })`.
- **Authentication (`cron-refresh.service.ts:40-67`, `route.ts:10-34`):** Enforces `CRON_SECRET.length >= 16` (`503` if missing), `Bearer` scheme (`401`), and constant-time SHA-256 `crypto.timingSafeEqual` (`401`).
- **Distributed Lock (`redis-cache.ts:336-370`, `cron-refresh.service.ts:144-157, 282-285`):** Uses `crypto.randomUUID()` `ownerToken`, `SET key ownerToken EX ttl NX`, and atomic Lua `GET == ownerToken -> DEL`. Non-owners cannot release the lock; `finally` guarantees release on errors/exceptions; concurrent requests return `skipped: true, skipReason: 'LOCK_ALREADY_HELD'`.

---

## 4. Logger and Secret Redaction — **PASS**

**Inspected:** `src/lib/monitoring/logger.ts`, `src/providers/*.ts`.

- **Recursive Sanitization (`logger.ts:83-130`):** Handles nested objects, arrays, `Error` instances (`{ name, message: sanitizeLogString(value.message) }`, omitting stack traces), `WeakSet` circular references (`[CIRCULAR]`), and depth `> 8` (`[TRUNCATED_DEPTH]`) without crashing or dropping non-sensitive diagnostic fields (`provider`, `statusCode`, `route`, `currency`).
- **Secret Patterns & Env Keys (`logger.ts:47-81`):** Redacts `postgres://`, `postgresql://`, `redis://`, `rediss://` URLs, `Bearer`, `Basic`, `x-api-key`, `x-origin-verify`, `SENSITIVE_KEY_PATTERN` keys, and env values for `GOLD_API_COM_API_KEY`, `GOLD_API_COM_KEY`, `GOLDAPI_API_KEY`, `GOLDAPI_KEY`, `METALS_API_KEY`, `EXCHANGERATE_API_KEY`, `CRON_SECRET`, `CLOUDFLARE_ORIGIN_SECRET`, `UPSTASH_REDIS_REST_TOKEN`.

---

## 5. Regression and Test Quality — **PASS**

**Inspected:** `tests/phase6_2_production_readiness.test.ts`, `.github/workflows/ci.yml`.

- Existing 15 security tests remain intact without weakened assertions; 4 new tests were added (19 total) covering proxy rules, bounded in-memory keys, `DEGRADED_LOCAL` cap, weekend `forceFx` isolation + lock release on crash, and recursive/circular secret redaction.
- Offline-safe exclusions (`phase5_2_3`, `phase5_2_4`, `phase5_2_5`) match `.github/workflows/ci.yml` for network-dependent staging tests.
- *Observed gap:* `DEGRADED_LOCAL` test passes a single `RateLimiter` instance directly, not exercising `enforceApiRateLimit()`'s default `new RateLimiter()` behavior.

### Observed Command Results

| Check | Command | Result |
|---|---|---|
| Phase 6.2 + 6.2.2 Tests | `npx vitest run tests/phase6_2_production_readiness.test.ts` | **PASS** — Exit `0` (`1` file, `19/19` tests passed) |
| Offline-Safe Suite | `npx vitest run --exclude "**/phase5_2_3*" --exclude "**/phase5_2_4*" --exclude "**/phase5_2_5*"` | **PASS** — Exit `0` (`21/21` files, `289/289` tests passed) |
| TypeScript | `npm run typecheck` | **PASS** — Exit `0` |
| ESLint | `npm run lint` | **PASS** — Exit `0` (`No ESLint warnings or errors`) |
| Prisma Schema | `npx prisma validate` | **PASS** — Exit `0` |
| Production Build | `npm run build` | **PASS** — Exit `0` (`22/22` pages built; all HTML routes `ƒ Dynamic`, `/robots.txt` & `/sitemap.xml` `○ Static`, Middleware `34.9 kB`) |
| Git Diff Whitespace | `git diff --check` | **PASS** — Exit `0` (zero whitespace errors) |

---

## 6. Data and Licensing Safeguards — **PASS**

- `GoldApiComProvider.allowsPermanentStorage` = `false` (`src/providers/gold-api-com.provider.ts:53`).
- `ExchangeRateApiProvider.allowsPermanentStorage` = `false as const` (`src/providers/exchangerate-api.provider.ts:37`).
- `FrankfurterFxProvider.isConfigured` = `false` (`src/providers/frankfurter.provider.ts:17`).
- `deriveFxFreshnessStatus()` (`src/domain/fx/fx-service.ts:40-61`) returns only `'DELAYED'` or `'STALE'` (never `'LIVE'`).
- `PricingService` (`src/domain/pricing/pricing-service.ts:346-352`) gates permanent DB writes behind `allowsPermanentStorage`; no permanent historical writes were introduced.

---

## 7. Git and Secret Inspection — **PASS**

- **Branch & HEAD:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903`
- **Modified Files (7):** `.env.example`, `src/app/api/prices/current/route.ts`, `src/app/api/prices/history/route.ts`, `src/app/api/prices/status/route.ts`, `src/app/layout.tsx`, `src/lib/cache/in-memory-cache.ts`, `src/lib/cache/redis-cache.ts`
- **Untracked Paths:** `.github/`, `docs/PHASE_6_0_PRODUCTION_INFRASTRUCTURE_AUDIT.md`, `docs/PHASE_6_1_PRODUCTION_ARCHITECTURE_AND_PROVISIONING_PLAN.md`, `docs/PHASE_6_2_1_INDEPENDENT_SECURITY_AUDIT.md`, `docs/PHASE_6_2_2_SECURITY_REMEDIATION_REPORT.md`, `docs/PHASE_6_2_PRODUCTION_CODE_AND_CI_READINESS.md`, `src/app/api/cron/`, `src/domain/ingestion/cron-refresh.service.ts`, `src/lib/monitoring/`, `src/lib/security/`, `src/middleware.ts`, `tests/phase6_2_production_readiness.test.ts`
- **Secret Checks:** `.gitignore` excludes `.env` and `.env*.local`; `git ls-files "*env*" "*.pem" "*.key" "*secret*"` shows zero tracked secrets; `.env.example` contains only placeholders; `NEXT_PUBLIC_` scan in `src/` returned `0` matches.

---

## Final Verdict: `REQUIRES FIXES`

Required before approval:
1. **Fix `enforceApiRateLimit()` default limiter (`src/lib/security/rate-limiter.ts:349`):** Use a module-level singleton `RateLimiter` (or shared `localFallback` store) so `DEGRADED_LOCAL` limits persist across HTTP requests on `/api/prices/{current,history,status}`, and add an integration test calling `enforceApiRateLimit()` repeatedly without passing a manual `RateLimiter` instance.
2. **Require `CLOUDFLARE_ORIGIN_SECRET` in `cloudflare` mode (`src/lib/security/rate-limiter.ts:151-164`):** Fail closed to `'untrusted-proxy-bucket'` (or log a critical misconfiguration warning) if `TRUSTED_PROXY_PROVIDER=cloudflare` without `CLOUDFLARE_ORIGIN_SECRET`.
3. **Run Real Browser Verification:** Execute a headless/real browser check against `next start` to confirm zero hydration errors, zero CSP violations, and working interactive routes.
