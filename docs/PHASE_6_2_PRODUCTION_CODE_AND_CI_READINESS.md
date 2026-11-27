# PHASE 6.2 — Production Code & CI Readiness

**Project:** Gold Price Platform

**Date:** 2026-11-26

**Git Baseline:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9`)

**Status:** Local implementation & offline verification complete (uncommitted; no provisioning, no deployment, no GitHub push).

---

## 1. Executive Summary

PHASE 6.2 implements the local code, security, scheduled-job, observability, and CI/CD foundations identified in PHASE 6.0 and PHASE 6.1:

- **Distributed API Rate Limiting:** Redis-backed atomic fixed-window rate limiting (`RateLimiter`) with bounded in-memory fallback, strict config validation, and graceful degradation when Redis is unavailable.
- **Security Headers (HSTS & Nonce CSP):** Edge `src/middleware.ts` applying cryptographic nonce-based CSP on HTML responses (zero `unsafe-inline`/`unsafe-eval` in production `script-src`), locked-down CSP on `/api/*`, and conditional HSTS (`max-age=31536000; includeSubDomains`, no `preload`) strictly on production HTTPS.
- **Scheduled Ingestion Endpoint (`/api/cron/refresh`):** Authenticated via `CRON_SECRET` (SHA-256 + `crypto.timingSafeEqual`), protected by an ownership-aware distributed lock (`SET NX EX` + atomic Lua compare-and-delete), market-closure aware (`isGlobalGoldMarketClosed()`), and FX daily-freshness compliant.
- **Structured Monitoring Foundation:** Sanitized JSON event logger (`src/lib/monitoring/logger.ts`) with pluggable `IMonitoringSink` and strict redaction of API keys, `Bearer` tokens, DB/Redis URLs, and `CRON_SECRET`.
- **CI/CD Readiness:** `.github/workflows/ci.yml` running `npm ci`, `prisma validate`, `typecheck`, `lint`, offline-safe `vitest`, and `npm run build` with zero secrets.
- **Rollback Readiness:** Documented rollback procedures for application, database, configuration, Redis, cron, and provider failures.

All licensing and persistence gates (`allowsPermanentStorage = false` for gold and FX, `FrankfurterFxProvider` disabled) remain strictly intact.

---

## 2. Files Changed & Created

### Created
- `src/lib/security/rate-limiter.ts` — Distributed Redis + bounded in-memory rate limiter, HTTP 429 builder, and header utilities.
- `src/lib/security/headers.ts` — Nonce CSP builder, API CSP builder, and conditional HSTS evaluator.
- `src/middleware.ts` — Request nonce forwarding (`x-nonce`) and security header enforcement.
- `src/lib/monitoring/logger.ts` — Sanitized structured JSON logger and `IMonitoringSink` abstraction.
- `src/domain/ingestion/cron-refresh.service.ts` — `CronRefreshService` with `CRON_SECRET` constant-time verification and ownership-aware distributed lock.
- `src/app/api/cron/refresh/route.ts` — `GET` and `POST` `/api/cron/refresh` endpoint.
- `.github/workflows/ci.yml` — Offline-safe CI workflow (no secrets, no prod migrations, no deploy).
- `tests/phase6_2_production_readiness.test.ts` — 15 unit/mock integration tests covering all PHASE 6.2 controls.
- `docs/PHASE_6_2_PRODUCTION_CODE_AND_CI_READINESS.md` — This report.

### Modified
- `src/lib/cache/redis-cache.ts` — Added `incrementWithWindow()`, `acquireLock()`, and `releaseLock()` (Lua atomic compare-and-delete).
- `src/lib/cache/in-memory-cache.ts` — Added matching `incrementWithWindow()`, `acquireLock()`, and `releaseLock()` for local dev/tests.
- `src/app/api/prices/current/route.ts` — Applied `enforceApiRateLimit()` (`getPublicPriceRateLimitConfig()`).
- `src/app/api/prices/history/route.ts` — Applied `enforceApiRateLimit()` (`getHistoryPriceRateLimitConfig()`).
- `src/app/api/prices/status/route.ts` — Applied `enforceApiRateLimit()` (`getPublicPriceRateLimitConfig()`).
- `.env.example` — Added template entries for `FX_CACHE_TTL_SECONDS`, `FX_PROVIDER_DISABLED`, `CRON_SECRET`, `GOLD_REFRESH_INTERVAL_SECONDS`, `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_PUBLIC_MAX`, `RATE_LIMIT_HISTORY_MAX`.

*(Note: `docs/PHASE_6_0_PRODUCTION_INFRASTRUCTURE_AUDIT.md` and `docs/PHASE_6_1_PRODUCTION_ARCHITECTURE_AND_PROVISIONING_PLAN.md` were preserved untouched.)*

---

## 3. API Rate-Limiting Design

- **Endpoints Protected:**
  - `/api/prices/current` & `/api/prices/status`: `RATE_LIMIT_PUBLIC_MAX` (default `60` req / `60s`).
  - `/api/prices/history`: stricter `RATE_LIMIT_HISTORY_MAX` (default `30` req / `60s`).
  - `/api/providers/health`: intentionally **not** rate-limited so Railway healthchecks and external uptime monitors are never blocked.
  - `/api/cron/refresh`: protected separately by `CRON_SECRET` Bearer auth.
- **Redis & Fallback:** Uses atomic Lua `INCR` + `EXPIRE` + `TTL` on `RedisCacheAdapter` when configured. If Redis is unreachable, emits a `redis_unavailable` monitoring event and fails open (`DEGRADED_BYPASS`) without leaking Redis URLs. Local development uses a bounded `Map` (`MAX_IN_MEMORY_RATE_KEYS = 5000`) or `InMemoryCacheAdapter`.
- **Identity & Headers:** Reads standard proxy headers (`cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`) and never trusts arbitrary client bypass headers. Emits `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` on HTTP `429`.

---

## 4. Security Header Design (`src/lib/security/headers.ts` & `src/middleware.ts`)

- **Application Audit:** Verified zero external font/analytics origins and zero inline `style={{...}}` in `src/`. JSON-LD in `src/components/seo/JsonLd.tsx` uses `type="application/ld+json"` (not executed by JS engines).
- **HTML CSP:** `default-src 'self'; script-src 'self' 'nonce-<nonce>' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`. (`'unsafe-eval'` is added **only** when `NODE_ENV === 'development'` for Next.js dev overlays).
- **API CSP:** `default-src 'none'; frame-ancestors 'none'; base-uri 'none'`.
- **HSTS:** `Strict-Transport-Security: max-age=31536000; includeSubDomains` emitted **only** when `APP_ENV`/`NODE_ENV` is `production` AND protocol/`x-forwarded-proto` is `https`. `preload` is intentionally omitted.
- **Preserved Headers:** `X-DNS-Prefetch-Control: on`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.

---

## 5. Cron Authentication & Distributed Lock Design

- **Authentication (`verifyCronAuthorization`):** Requires `CRON_SECRET` (`>= 16` chars; returns `503` if unconfigured, `401` if header missing/invalid). Compares SHA-256 digests via `crypto.timingSafeEqual` so length differences cannot leak.
- **Ownership-Aware Distributed Lock:** `CronRefreshService` generates a per-run `ownerToken = crypto.randomUUID()`, acquires `<env>:lock:cron:refresh:<country>` via `SET key ownerToken NX EX 45`, and releases it in `finally` using an atomic Lua compare-and-delete (`GET == ownerToken -> DEL`). A slow/failed run cannot delete another run's lock.
- **Schedule & Market Rules:**
  - Respects `isGlobalGoldMarketClosed()` (skips gold fetch during weekend close).
  - Gold refresh interval is configurable via `GOLD_REFRESH_INTERVAL_SECONDS` (conservative default `300`s / 5 min; **pending `gold-api.com` commercial agreement**).
  - FX refresh relies on `FxService` 12-hour (`43200`s) cache and preserves `DELAYED` / `STALE` / `PROVIDER_ERROR` / `UNAVAILABLE` (never `LIVE`).

---

## 6. Monitoring Foundation (`src/lib/monitoring/logger.ts`)

Tracks low-cardinality structured JSON events for: `gold_provider_success`, `gold_provider_failure`, `fx_provider_success`, `fx_provider_failure`, `ingestion_job_success`, `ingestion_job_failure`, `redis_unavailable`, `postgresql_unavailable`, `stale_gold_data`, `stale_fx_data`, `rate_limit_rejected`, and `internal_auth_failure`.
No external monitoring accounts or paid SDKs were installed; `setMonitoringSink(sink)` provides an integration point for future Sentry/BetterStack wiring.

---

## 7. CI/CD Workflow (`.github/workflows/ci.yml`)

Runs on `push` (`master`, `main`) and `pull_request`:
1. `npm ci` (committed `package-lock.json`)
2. `npx prisma validate`
3. `npm run typecheck`
4. `npm run lint`
5. Offline-safe `vitest` (`--exclude "**/phase5_2_3*" --exclude "**/phase5_2_4*" --exclude "**/phase5_2_5*"`)
6. `npm run build` (`NODE_ENV=production`)

Contains zero secrets, never runs DB migrations, and never triggers deployments.

---

## 8. Rollback Procedure

1. **Application Release Rollback:** In Railway, select the previous healthy deployment and trigger **1-click Rollback** (stateless container, no persistent volumes).
2. **Database Migration Rollback Limitations:** Prisma migrations are **not** automatically reversible (`prisma migrate deploy` is forward-only). Any schema rollback requires restoring a Supabase Pro daily snapshot or applying an explicit tested down-migration SQL script.
3. **Configuration Rollback:** Revert changed variables in Railway Variables (e.g., `CACHE_DRIVER`, `GOLD_REFRESH_INTERVAL_SECONDS`) and redeploy.
4. **Redis Cache Reconstruction:** If production Redis is flushed or replaced, no manual restore is needed; restart the app or call `/api/cron/refresh` (with `CRON_SECRET`) to repopulate `production:gold:prices:*` and `production:fx:usd:rates`. Never run `FLUSHDB`/`FLUSHALL`.
5. **Scheduled Job Disablement:** Disable the Railway Cron trigger or unset/rotate `CRON_SECRET` (causes `/api/cron/refresh` to fail closed with `503`/`401` immediately).
6. **Provider Failure & Stale Data Fallback:** If `gold-api.com` or `ExchangeRate-API` fails, `RedisCacheAdapter.getStale()` serves `stale:` entries tagged `PROVIDER_ERROR` / `STALE`; if no stale entry exists, the BFF fails closed with `503` (`PRICE_DATA_UNAVAILABLE`) without fabricating prices.

---

## 9. Verification Results (Observed)

| Check | Result | Notes |
|---|---|---|
| `npx vitest run tests/phase6_2_production_readiness.test.ts` | ✅ **15/15 passed** | Exit `0` |
| Offline-safe suite (`--exclude phase5_2_3/4/5*`) | ✅ **21/21 files, 285/285 tests passed** | Exit `0` (excludes 3 live-network staging files requiring Supabase/Upstash) |
| `npm run typecheck` | ✅ **Passed** | Exit `0` |
| `npm run lint` | ✅ **Passed** | Exit `0` (0 warnings, 0 errors) |
| `npx prisma validate` | ✅ **Passed** | Schema valid |
| `npm run build` | ✅ **Passed** | Exit `0`; 22/22 static pages, 20 routes, `Middleware 34.9 kB` |
| `git diff --check` | ✅ **Passed** | Zero whitespace errors |
| `NEXT_PUBLIC_` scan in `src/` | ✅ **Passed** | Zero occurrences |

---

## 10. Remaining Infrastructure Dependencies & Licensing Blockers

- **Infrastructure:** No Railway, Supabase Prod, Upstash Prod, Cloudflare DNS, or GitHub remote has been provisioned yet (awaiting user approval).
- **Licensing Blockers:** `gold-api.com` written commercial/BFF/ad/storage confirmation and `ExchangeRate-API` permanent storage rights remain **unverified**. `allowsPermanentStorage = false` remains enforced, and `FrankfurterFxProvider` remains disabled.
- **Known Limitations:** Rate-limiter fallback in local dev is process-local (distributed enforcement requires `CACHE_DRIVER=redis` in production). External monitoring alerts are not active until Sentry/BetterStack is provisioned.
- **Recommended Next Phase:** User review of PHASE 6.2 changes → explicit approval for GitHub remote + CI verification → **PHASE 6.3** (Production Resource Provisioning & Staging/Prod Readiness).
