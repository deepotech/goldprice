# PHASE 6.0 — Production Infrastructure Audit (READ-ONLY)

**Project:** Gold Price Platform

**Date:** 2026-11-26

**Audit Mode:** Strictly Read-Only (no source code, configuration, `.env`, database, Redis, DNS, or Git history modified)

**Git Baseline:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9`)

**Decision:** **NOT READY FOR PRODUCTION LAUNCH** — Infrastructure, scheduling, observability, and licensing gaps must be resolved in PHASE 6.1+ before production deployment.

---

## 1. Executive Summary

The Gold Price Platform has completed application-level architecture through PHASE 5.3.3 (`gold-api.com` XAU/USD integration, `ExchangeRate-API` Open Access daily FX integration for 21 Arab-market currencies, multi-currency pricing engine, Arabic-first Next.js 15 App Router UI, and staging PostgreSQL/Redis integration).

However, a read-only audit of the production infrastructure confirms that **the platform is currently configured only for local development and staging**, and **is not ready for production launch**:

1. **No production hosting, CI/CD, or deployment configuration exists** (`vercel.json`, `Dockerfile`, `.github/workflows` are all absent).
2. **No production PostgreSQL or Redis instances are provisioned** — `.env` currently points to staging Supabase (`opgarneuzabegfircgqc`) and staging Upstash (`quiet-starfish-159263.upstash.io`).
3. **No production scheduler or cron endpoint exists** — `LivePriceIngestionService` (`src/domain/ingestion/live-price-ingestion.service.ts`) is not wired to any cron route or worker, and `PricingService` refreshes on-demand on cache miss (60s gold TTL, 12h FX TTL).
4. **Security headers and API protections are incomplete** — `next.config.mjs` lacks `Strict-Transport-Security` (HSTS) and `Content-Security-Policy` (CSP), and there is no `src/middleware.ts` or HTTP rate limiting on `/api/*`.
5. **Monitoring, alerting, and formal backup/DR runbooks are not yet implemented** in production.
6. **Legal/licensing blockers remain unresolved** — `gold-api.com` written commercial/storage confirmations and `ExchangeRate-API` permanent-storage rights are still unverified; permanent historical storage remains technically gated off (`allowsPermanentStorage = false`).

---

## 2. Verified Current Infrastructure & Git Baseline

### 2.1 Git Baseline (Verified)
- **Branch:** `master`
- **Current HEAD:** `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9 — PHASE 5.3.3: Multi-Currency FX Provider Integration`)
- **Parent Commits:** `b58600c` (Phase 5.3.2), `8c95f5f` (Phase 5.3.1)
- **Working Tree Before Audit:** Clean (no uncommitted changes)
- **Remotes:** None configured (`git remote -v` returned empty; no GitHub remote linked locally)
- **Production vs. Staging Config:** Only `.env` (configured for `APP_ENV=staging`) and `.env.example` (template for `development`) exist locally. No `.env.production` or deployment platform environment exists.

### 2.2 Runtime & Toolchain (Verified)
- **Next.js:** `^15.1.7` in `package.json` (installed `15.5.29`), App Router
- **React:** `^19.0.0`
- **Node.js (local):** `v24.20.0` (`@types/node`: `^22.13.4`)
- **npm:** `11.5.1` with `package-lock.json`
- **Prisma:** `^6.4.1` (`@prisma/client` and `prisma`)
- **Redis Client:** `ioredis` `^6.0.0`
- **Validation:** `zod` `^3.24.2`
- **Offline Dependency Audit:** `npm audit --offline` → `found 0 vulnerabilities`

---

## 3. Hosting and Deployment Compatibility Assessment

### 3.1 Application Runtime Characteristics (Verified)
- **Build & Start Scripts (`package.json`):** `next build` / `next start` (standard Node.js server build; `output` is not set to `'export'` or `'standalone'` in `next.config.mjs`).
- **API Routes (`src/app/api/`):**
  - `GET /api/prices/current` (`src/app/api/prices/current/route.ts`)
  - `GET /api/prices/history` (`src/app/api/prices/history/route.ts`)
  - `GET /api/prices/status` (`src/app/api/prices/status/route.ts`)
  - `GET /api/providers/health` (`src/app/api/providers/health/route.ts`)
- **Database & Cache:** Uses `@prisma/client` (TCP PostgreSQL) and `ioredis` (TCP/TLS `rediss://` connections).
- **In-Process State Caveat:** `FxService` (`src/domain/fx/fx-service.ts`) and `RedisCacheAdapter` (`src/lib/cache/redis-cache.ts`) use an in-memory `inFlightRequests` `Map` for single-flight coalescing, and `PricingService` tracks `lastKnownValidTick` in instance memory (`src/domain/pricing/pricing-service.ts`). In serverless multi-instance environments (e.g. Vercel), in-memory state is not shared across invocations/instances, making centralized Redis (`CACHE_DRIVER=redis`) mandatory for cache coalescing and shared state.

### 3.2 Platform Evaluation

| Platform | Compatibility | Strengths | Limitations / Risks for This App |
|---|---|---|---|
| **1. Vercel** | **PARTIAL / GOOD** (with `CACHE_DRIVER=redis`) | Native Next.js 15 App Router support, automatic HTTPS/CDN, Edge network, built-in Cron (`vercel.json`). | Serverless functions are ephemeral: `inFlightRequests` and `lastKnownValidTick` do not persist across cold starts/instances. `ioredis` TCP connections can accumulate under high concurrency (Upstash HTTP REST or careful connection reuse is preferred). Hobby plan limits cron frequency (1x/day); Pro ($20/mo) needed for commercial use & frequent crons. |
| **2. Railway** | **PASS / HIGHLY SUITABLE** | Long-lived Node.js container (`next start`) preserves `ioredis` persistent TCP connection, `inFlightRequests` coalescing, and `lastKnownValidTick`. Easy co-located PostgreSQL/Redis or external Supabase/Upstash. Built-in cron services or worker container. | Single-region unless scaled; no built-in global CDN edge caching without Cloudflare in front. |
| **3. Conventional VPS (e.g. Hetzner / DigitalOcean + Docker/PM2 + Nginx)** | **PASS** (Higher Ops Burden) | Full control over persistent Node.js processes, system cron, `ioredis` TCP connections, and predictable flat cost. | Requires manual OS patching, TLS setup (unless behind Cloudflare), process supervision, zero-downtime deploy scripts, and backup management. |

### 3.3 Recommended Hosting Architecture
- **Best fit for early-stage commercial launch:** **Cloudflare (Free DNS/CDN/SSL/WAF) in front of Railway (Next.js persistent container)** OR **Vercel Pro + Upstash Redis + Supabase PostgreSQL**.
- **Why Railway + Cloudflare stands out technically:** Because `RedisCacheAdapter` uses `ioredis` (persistent TCP/TLS) rather than Upstash's stateless REST client, and `PricingService` / `FxService` rely on in-process single-flight `Map` coalescing and `lastKnownValidTick`, a persistent Node.js runtime (Railway) eliminates serverless cold-start connection churn and maximizes single-flight efficiency, while Cloudflare provides global CDN, DDoS protection, and HTTPS edge termination.

---

## 4. PostgreSQL Assessment

### 4.1 Verified Staging Setup
- **Provider:** Supabase (Staging project ref `opgarneuzabegfircgqc`, AWS `eu-west-1`, verified in `docs/PHASE_5_2_2_STAGING_MIGRATION_REPORT.md`).
- **PostgreSQL Version:** `17.12` (verified in Phase 5.2.2).
- **Schema & Migrations (`prisma/schema.prisma`):**
  - 5 tables: `price_snapshots`, `historical_prices`, `provider_health`, `anomaly_events`, `ingestion_batches`.
  - Financial columns strictly use `Decimal(12, 4)` / `Decimal(14, 6)` / `Decimal(14, 4)` / `Decimal(8, 4)`.
  - 1 applied migration: `20261122000000_init_persistent_infrastructure`.
- **Connection Pooling (`prisma/schema.prisma`):**
  - `url = env("DATABASE_URL")` (pooled PgBouncer endpoint, port `6543` with `?pgbouncer=true` for transaction pooling).
  - `directUrl = env("DIRECT_URL")` (direct session endpoint, port `5432` for `prisma migrate deploy`).
- **SSL/TLS:** Enforced by Supabase (`sslmode=require` recommended in production connection strings).
- **Production Database Status:** **Does NOT exist yet.** Only the staging Supabase database exists.
- **Offline Reachability Note:** In this read-only audit environment without external network access, `npx prisma migrate status` could not reach `aws-1-eu-west-1.pooler.supabase.com:5432` (`P1001`).

### 4.2 Licensing Gate Preservation (Critical)
- `PricingService` (`src/domain/pricing/pricing-service.ts` lines 345–352) enforces:
  - `activeProvider.allowsPermanentStorage !== false`
  - `fetchResult.providerName !== 'gold-api.com'`
  - `Boolean(fxResolution.metadata?.fxAllowsPermanentStorage)`
- Currently, **0 permanent gold or FX snapshots** are written to PostgreSQL. Only operational tables (`provider_health`, and `anomaly_events` if triggered) may receive writes.
- **Production Requirement:** Provision a **separate, dedicated production PostgreSQL database** (never share the staging Supabase project), preserve the `allowsPermanentStorage = false` gates, and enable automated daily backups + Point-in-Time Recovery (PITR) on the production plan.

---

## 5. Redis Assessment

### 5.1 Verified Staging Setup
- **Provider:** Upstash Redis (Staging host `quiet-starfish-159263.upstash.io:6379`, verified in `docs/PHASE_5_2_4_REDIS_INTEGRATION_REPORT.md`).
- **Protocol & TLS:** `ioredis` over TCP/TLS (`rediss://`, port `6379`).
- **Driver Toggle (`src/lib/cache/cache-factory.ts`):** Controlled by `CACHE_DRIVER` (`memory` by default; `redis` requires both `CACHE_DRIVER=redis` and `REDIS_URL`). Note: `.env` currently has `CACHE_DRIVER=memory` as the default.
- **Namespace Isolation (`src/domain/environment/environment-guard.ts`):**
  - `buildIsolatedCacheKey(environment, rawKey)` prefixes all keys with `development:`, `staging:`, `production:`, or `simulated:`.
  - Gold prices key: `<env>:gold:prices:<country>` (60s TTL in `PricingService`).
  - FX rates key: `<env>:fx:usd:rates` (default `43200`s / 12h TTL in `FxService`).
- **Stale Retention (`src/lib/cache/redis-cache.ts`):** Every `set()` also writes a `stale:<key>` backup with `max(ttlSeconds * 10, 3600)` TTL for outage fallback.
- **Error Handling & Reconnection:** `connectTimeout: 3000`, `maxRetriesPerRequest: 2`, `retryStrategy` up to 3 attempts, and graceful `null` fallback on read/write errors.
- **Dangerous Command Protection (`src/lib/cache/redis-cache.ts` lines 232–260):**
  - `clear()` throws `UNSAFE_REDIS_CLEAR_DISABLED` unless an explicit `ownedNamespace` is configured.
  - `clearNamespace()` uses cursor-based `SCAN` + batched `DEL`. **No `FLUSHDB`, `FLUSHALL`, or `KEYS *` commands exist in `src/`.**

### 5.2 Production Redis Recommendation
- Provision a **dedicated production Upstash Redis database** (separate from staging `quiet-starfish-159263.upstash.io`) with `rediss://` TLS enabled, `CACHE_DRIVER=redis`, `APP_ENV=production`, and `noeviction` or `allkeys-lru` eviction policy (prefer `volatile-lru` or `noeviction` with small memory footprint, as key count is very low: <50 keys).

---

## 6. Domain, DNS, HTTPS, and CDN

### 6.1 Verified Evidence
- **Canonical Domain in Code (`src/app/layout.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/sa/page.tsx`):** `https://goldpriceplatform.com`
- **Actual Domain Registration & DNS Provider:** **UNKNOWN** — No registrar, DNS zone files, or Cloudflare/DNS dashboard evidence exists in the repository. It is unknown whether `goldpriceplatform.com` is currently registered or pointed to any host.
- **Redirect Behavior:** `src/app/sitemap.ts` notes that `/` redirects to `/sa`.
- **HTTPS & Security Headers (`next.config.mjs`):**
  - Present: `X-DNS-Prefetch-Control: on`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `poweredByHeader: false`.
  - **Missing:** `Strict-Transport-Security` (HSTS), `Content-Security-Policy` (CSP), `Permissions-Policy`.

### 6.2 Proposed Production DNS & CDN Architecture *(Recommendation)*
1. **DNS & Proxy:** Cloudflare (Full Strict SSL/TLS mode) managing `goldpriceplatform.com` and `www.goldpriceplatform.com`.
2. **Canonical Redirect:** HTTP `301` redirect from `www.goldpriceplatform.com` → `https://goldpriceplatform.com` (matching `metadataBase` and `sitemap.ts`), and `http://` → `https://` Always Use HTTPS.
3. **HSTS:** Enable `Strict-Transport-Security: max-age=31536000; includeSubDomains` at Cloudflare or `next.config.mjs` once TLS is verified.
4. **CDN Caching Rules:**
   - Static assets (`/_next/static/*`): Long-lived immutable cache.
   - API routes (`/api/prices/*`): Bypass CDN edge cache (or very short `s-maxage=15, stale-while-revalidate=30`) so freshness statuses (`LIVE`, `DELAYED`, `STALE`, `MARKET_CLOSED`) remain accurate.

---

## 7. Environment Variables and Secrets Inventory

Inspected from `.env.example`, `.env` (variable names only; **zero values read or exposed**), and `src/` (`process.env.*` scan).

| Variable Name | Req / Opt | Scope | Purpose | Dev / Stg / Prod | Prod Configured? |
|---|---|---|---|---|---|
| `NODE_ENV` | Required | Server | Node runtime mode (`development` / `production`) | All | **No** |
| `APP_ENV` | Required | Server | Environment isolation (`development`/`staging`/`production`) | All | **No** |
| `DATABASE_URL` | Required | Server | Pooled PostgreSQL URL (PgBouncer) | Stg / Prod | **No** (Staging only) |
| `DIRECT_URL` | Required | Server/CLI | Direct PostgreSQL URL for `prisma migrate` | Stg / Prod | **No** (Staging only) |
| `CACHE_DRIVER` | Required | Server | `'memory'` or `'redis'` (`redis` required in Prod) | All | **No** |
| `REDIS_URL` | Req (if redis) | Server | `rediss://` TCP/TLS URL for `ioredis` | Stg / Prod | **No** (Staging only) |
| `UPSTASH_REDIS_REST_URL` | Optional | Server | Present in `.env` (unused by `ioredis` adapter) | Stg | **No** |
| `UPSTASH_REDIS_REST_TOKEN` | Optional | Server | Present in `.env` (unused by `ioredis` adapter) | Stg | **No** |
| `GOLD_API_COM_API_KEY` | Required | Server | Primary gold provider (`gold-api.com`) credential | Stg / Prod | **No** (Staging key only) |
| `GOLD_API_COM_KEY` | Optional | Server | Alias fallback for `GOLD_API_COM_API_KEY` | Stg / Prod | **No** |
| `GOLDAPI_API_KEY` / `GOLDAPI_KEY` | Optional | Server | Legacy GoldAPI.io credential (unused when `gold-api.com` active) | Optional | **No** |
| `METALS_API_KEY` | Optional | Server | Backup Metals-API credential (requires paid plan) | Optional | **No** |
| `FX_CACHE_TTL_SECONDS` | Optional | Server | FX cache TTL in seconds (default `43200`, bounds `60..86400`) | All | **No** (Uses default) |
| `FX_PROVIDER_DISABLED` | Optional | Server | Set `'true'` to disable `ExchangeRateApiProvider` | All | **No** |
| `CRON_SECRET` / Ingestion Auth | **Missing** | Server | Not yet defined in code or `.env.example` (needed for PHASE 6.1) | Prod | **No** |

### Security Verification of Secrets
- **No `NEXT_PUBLIC_*` secrets:** Verified across `src/` — zero `NEXT_PUBLIC_` environment variables exist.
- **Git protection:** `.gitignore` includes `.env` and `.env*.local`; no `.env` files are tracked in Git.
- **Credential separation:** Staging `.env` credentials must **never** be reused in production; new production keys/databases must be provisioned in the hosting secret manager.

---

## 8. Background Jobs and Scheduling Assessment

### 8.1 Current State (Verified)
- `PricingService.getCurrentPrices()` (`src/domain/pricing/pricing-service.ts`) fetches gold (`gold-api.com`, 60s cache TTL) and FX (`ExchangeRate-API`, 12h cache TTL) **on-demand when the cache misses**.
- `LivePriceIngestionService` (`src/domain/ingestion/live-price-ingestion.service.ts`) exists in `src/domain/ingestion/`, implementing an 11-step ingestion pipeline, **but**:
  1. It is not connected to any HTTP cron route (`/api/cron/*` does not exist) or background worker.
  2. It uses `calculateSaudiGoldPrices()` (SAR-only) rather than multi-currency `FxService` resolution.
- **Market Hours Awareness:** `isGlobalGoldMarketClosed()` (`src/domain/status/data-status-manager.ts`) already tracks London market hours (Friday 21:00 London close to Sunday 22:00 London open, including BST/UTC).

### 8.2 Target Production Scheduling Architecture *(Recommendation)*
To avoid visitor-triggered cold misses and rate spikes while respecting provider limits and licensing:
1. **Create a protected internal refresh endpoint** (e.g., `POST /api/internal/refresh` or `GET /api/cron/refresh`) authenticated via `Authorization: Bearer <CRON_SECRET>` (timing-safe comparison).
2. **Gold Refresh Cadence:** Every **1–5 minutes** during open market hours (Monday–Friday), and **paused or reduced** during weekend market close (`isGlobalGoldMarketClosed()`).
3. **FX Refresh Cadence:** Every **12 hours** (`43200`s) via `FxService` (matching ExchangeRate-API's daily update cycle; daily FX data remains labeled `DELAYED` or `STALE`, **never `LIVE`**).
4. **Concurrency & Recovery:**
   - Distributed Redis lock (`SET key val NX EX 30`) or single-flight coalescing prevents duplicate concurrent cron executions.
   - If a scheduled run fails, `RedisCacheAdapter` serves the `stale:` backup with `PROVIDER_ERROR` / `STALE` status until the next successful run.
5. **Scheduler Choice:**
   - On **Vercel Pro**: `vercel.json` Cron Jobs calling `/api/cron/refresh` with `CRON_SECRET`.
   - On **Railway**: Railway Cron Service or lightweight worker calling the internal refresh service.

---

## 9. Security and Observability Assessment

### 9.1 Security Controls Audit

| Control | Current Status | Evidence | Gap / Action Required |
|---|---|---|---|
| **Security Headers** | **PARTIAL** | `next.config.mjs` sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `poweredByHeader: false` | Add `Strict-Transport-Security` (HSTS) and `Content-Security-Policy` (CSP). |
| **API Input Validation** | **PASS** | `route.ts` validates `country`, `currency` (`/^[A-Z]{3}$/`), `carat`, `limit`/`offset`, ISO timestamps, and `simulate` (`validateSimulationParam`). | None. |
| **Simulation Production Guard** | **PASS** | `environment-guard.ts` throws `SimulationBlockedInProductionError` (HTTP `403`) if `APP_ENV=production` and `simulate=true`. | Ensure `APP_ENV=production` is set in prod. |
| **Rate Limiting** | **FAIL** | No `src/middleware.ts` or per-IP rate limiting on `/api/*`. | Add Cloudflare WAF rate limiting and/or Redis sliding-window rate limiter on `/api/*`. |
| **Request Size Limits** | **PARTIAL** | All 4 API routes are `GET`-only (no JSON body parsing). | Enforce limits if `POST` cron/admin routes are added. |
| **Provider Timeout & Retry** | **PASS** | `GoldApiComProvider` & `ExchangeRateApiProvider` use `AbortController` timeouts (5000ms) and bounded retries. | None. |
| **Error Sanitization & Redaction** | **PASS** | `redactProviderSecret()` strips keys; `checkDatabaseHealth()` returns generic messages. | Audit `route.ts` `500` error messages (`(error as Error)?.message`) to ensure internal stack/host strings are never leaked in production. |
| **Health Endpoint Exposure** | **PARTIAL** | `GET /api/providers/health` is public without auth; exposes provider names, latencies, and environment name (`APP_ENV`). | Consider restricting detailed diagnostics behind a bearer token or keeping only minimal public status. |
| **Cron Authentication** | **FAIL** | No cron route or `CRON_SECRET` implemented yet. | Implement `CRON_SECRET` verification in PHASE 6.1. |
| **Dependency Vulnerabilities** | **PASS** | `npm audit --offline` → `0 vulnerabilities`. | Re-run online `npm audit` in CI/CD. |

### 9.2 Observability & Monitoring Recommendations *(Low-Cost)*
Currently, there is **no external APM, error tracking, or uptime alerting**. Recommended low-cost production stack:
- **Uptime & Endpoint Checks:** BetterStack / UptimeRobot (Free tier) polling `/sa` and `/api/providers/health` every 1–5 minutes.
- **Error Tracking:** Sentry (Developer Free tier: 5,000 events/month) for Next.js server and client exceptions.
- **Alert Triggers Needed:** Gold provider `consecutiveFailures >= 3`, FX status `STALE` / `UNAVAILABLE`, PostgreSQL/Redis health failure, cron job missed execution (>10 min overdue), and HTTP 5xx spike.

---

## 10. Backups and Disaster Recovery

### 10.1 Current State
- **PostgreSQL:** Staging Supabase Free tier has no PITR and limited/no automated backup guarantees suitable for production.
- **Redis:** Ephemeral cache; Upstash free tier does not provide cross-region DR. Loss of Redis is non-fatal (cache rebuilds from providers), provided upstream providers are reachable.
- **Source Code:** Local Git `master` only — **no GitHub remote is configured (`git remote -v` empty)**, creating a single-point-of-failure risk on the local workstation!
- **Environment Variables:** Stored only in local `.env` (not backed up in a secret manager).

### 10.2 Recommended Production Targets & Controls
- **RTO (Recovery Time Objective):** **≤ 30 minutes** (redeploy container/Vercel build + restore env vars).
- **RPO (Recovery Point Objective):** **≤ 24 hours** (daily automated DB snapshots; **≤ 1 hour** if Supabase Pro PITR is enabled, though permanent gold/FX history is currently disabled).
- **Mandatory Actions:**
  1. Push repository to a private GitHub remote (when authorized in a future phase) for source durability and CI/CD.
  2. Store production secrets in the hosting platform's encrypted secret manager + an offline password manager (1Password/Bitwarden).
  3. Enable Supabase Pro daily backups + PITR for production PostgreSQL.

---

## 11. Performance and Cost Scenarios

> **Note:** Prices below are public list estimates requiring confirmation at purchase time. Gold and FX provider subscriptions are **excluded** from infrastructure totals unless explicitly noted, as licensing confirmations are still pending (`NO-GO` in Phase 5.3.0.5).

### Scenario A: Minimum-Cost Launch (Initial Traffic: 0–50K visits/mo)
| Component | Recommended Service | Monthly Est. Cost | Status / Reason |
|---|---|---|---|
| Hosting | Railway Hobby (or Vercel Hobby non-commercial eval; Pro required for commercial) | $5.00 | Persistent Node.js server; supports `ioredis` TCP |
| PostgreSQL | Supabase Free (dedicated new prod project) | $0.00 | Sufficient while permanent history is disabled (500MB limit) |
| Redis | Upstash Redis Pay-As-You-Go / Free tier | $0.00 – $2.00 | <50 keys, very low command volume |
| Scheduler/Worker | Railway Cron / GitHub Actions / External cron | $0.00 | Triggers `/api/cron/refresh` |
| Monitoring | Sentry Free + UptimeRobot Free | $0.00 | Basic uptime + error alerts |
| CDN / DNS | Cloudflare Free | $0.00 | SSL, DDoS, DNS, edge caching |
| Backups | Manual `pg_dump` + Private Git repo | $0.00 | Free tier has no Supabase PITR |
| **Total (Infra Only)** | | **~$5.00 – $7.00 / mo** | *Excludes domain (~$15/yr) & data provider plans* |

### Scenario B: Balanced Production (Commercial Launch: 50K–250K visits/mo)
| Component | Recommended Service | Monthly Est. Cost | Status / Reason |
|---|---|---|---|
| Hosting | Vercel Pro ($20) or Railway Pro ($20) | $20.00 | Commercial ToS compliant, better concurrency & cron |
| PostgreSQL | Supabase Pro | $25.00 | Daily backups, 7-day PITR, higher connection limits |
| Redis | Upstash Redis Pro / Pay-As-You-Go | $10.00 | Dedicated prod instance, low latency, TLS |
| Scheduler/Worker | Built-in Vercel/Railway Cron | $0.00 | Included in Pro hosting |
| Monitoring | Sentry Free/Team + BetterStack Basic | $0.00 – $15.00 | Multi-channel alerts (Slack/Email) |
| CDN / DNS | Cloudflare Free / Pro ($20 opt) | $0.00 | Free plan covers DNS, SSL, basic WAF |
| Backups | Supabase Pro Automated + PITR | $0.00 | Included in Supabase Pro |
| **Total (Infra Only)** | | **~$55.00 – $70.00 / mo** | *Recommended for commercial launch* |

### Scenario C: Growth-Ready (High Traffic: 250K–1M+ visits/mo, Multi-Country)
| Component | Recommended Service | Monthly Est. Cost | Status / Reason |
|---|---|---|---|
| Hosting | Railway Scale / Multi-region Vercel Pro + Bandwidth | $50.00 – $80.00 | Auto-scaling across MENA/EU edge |
| PostgreSQL | Supabase Pro + Compute Add-on (Small/Medium) | $40.00 – $75.00 | Dedicated compute & higher PgBouncer pool |
| Redis | Upstash Redis Fixed / Multi-Region | $20.00 – $40.00 | Low-latency MENA/EU read replicas |
| Scheduler/Worker | Dedicated Railway Worker Service | $5.00 – $10.00 | Isolated ingestion & health monitoring |
| Monitoring | BetterStack + Sentry Team | $25.00 – $50.00 | SLA tracking, log retention, incident paging |
| CDN / DNS | Cloudflare Pro | $20.00 | Advanced WAF, Polish, custom cache rules |
| Backups | Supabase PITR (14–30d) | $0.00 – $25.00 | Included / extended retention |
| **Total (Infra Only)** | | **~$160.00 – $280.00 / mo** | *Excludes commercial Gold/FX API subscriptions* |

---

## 12. Production Readiness Scorecard

| Area | Status | Evidence | Required Action |
|---|---|---|---|
| **Application build** | **PASS** | `npm run typecheck`, `npm run lint`, `npx prisma validate`, `next build` all pass cleanly; `npm audit --offline` shows 0 vulnerabilities. | None. |
| **Hosting** | **FAIL** | No `vercel.json`, `Dockerfile`, or cloud hosting configured. | Provision Railway or Vercel Pro + configure env vars. |
| **PostgreSQL** | **PARTIAL** | Staging Supabase (`17.12`) migrated & verified; Prisma pooling (`DATABASE_URL`/`DIRECT_URL`) configured. No production DB exists. | Provision dedicated production Supabase instance + run `prisma migrate deploy`. |
| **Redis** | **PARTIAL** | `RedisCacheAdapter` + namespace isolation + `SCAN`/`DEL` verified on staging Upstash (`rediss://`). `.env` defaults to `CACHE_DRIVER=memory`. | Provision dedicated production Upstash instance + set `CACHE_DRIVER=redis`. |
| **Domain/DNS** | **UNKNOWN** | `goldpriceplatform.com` hardcoded in `layout.tsx`, `sitemap.ts`, `robots.ts`; registrar and DNS provider unknown. | Verify domain ownership, configure Cloudflare DNS, verify `www` → root redirect. |
| **HTTPS** | **PARTIAL** | Security headers in `next.config.mjs`, but no `Strict-Transport-Security` (HSTS) or live TLS termination configured. | Enable Cloudflare Full (Strict) TLS + HSTS header. |
| **Environment variables** | **PARTIAL** | `.env.example` and `.gitignore` cleanly protect secrets; zero `NEXT_PUBLIC_` secrets. No production env vars set. | Populate all production secrets in hosting secret manager; add `CRON_SECRET`. |
| **Background jobs** | **FAIL** | `LivePriceIngestionService` exists but has no cron route, scheduler, or distributed lock. | Build `/api/cron/refresh` protected by `CRON_SECRET` + configure scheduler. |
| **Security** | **PARTIAL** | Zod validation, secret redaction, simulation guard (`403` in prod) verified. Missing rate limiting (`middleware.ts`), CSP, HSTS, and health auth. | Add WAF/API rate limiting, CSP/HSTS headers, and sanitize 500 error outputs. |
| **Monitoring** | **FAIL** | No Sentry, uptime monitors, or failure alerts configured. | Integrate Sentry + UptimeRobot/BetterStack before launch. |
| **Backups** | **FAIL** | No GitHub remote configured (`git remote -v` empty); staging DB lacks PITR; no secret backup documented. | Push to private GitHub repo, enable Supabase Pro backups, store secrets safely. |
| **Provider licensing** | **BLOCKED** | `gold-api.com` commercial/BFF/ad/DB terms unconfirmed in writing; `ExchangeRate-API` permanent storage unconfirmed; `Frankfurter` disabled. | Obtain written licensing confirmations (or switch to confirmed commercial tier) before launch. |
| **Data retention** | **PASS** | `allowsPermanentStorage = false` technically enforced in `PricingService` (`0` DB writes confirmed in staging). | Keep permanent storage disabled until written licensing permits it. |
| **Deployment pipeline** | **FAIL** | No `.github/workflows` CI/CD pipeline or automated staging/prod deploy gates. | Create GitHub Actions CI (`typecheck`, `lint`, `test`, `build`) before prod deploy. |

---

## 13. Licensing and Commercial Launch Blockers

Technical readiness is **separate** from legal/licensing readiness. Even once all infrastructure items in Section 12 are completed, production launch remains **BLOCKED** until the following are resolved:

1. **`gold-api.com` Written Confirmation Required (Phase 5.3.0.5):**
   - Confirm commercial public display on an ad- and affiliate-monetized website.
   - Confirm internal Next.js BFF usage (`/api/prices/*`) serving only our own frontend.
   - Confirm upstream XAU benchmark provenance (ensure no undisclosed LBMA/ICE sub-licensing conflict).
   - Confirm permanent PostgreSQL historical storage rights and post-cancellation data retention.
2. **ExchangeRate-API Open Access:**
   - Mandatory visible attribution (`Rates By Exchange Rate API` linking to `https://www.exchangerate-api.com`) is implemented in `Footer.tsx` and `/sa/page.tsx`.
   - Permanent historical FX storage rights remain unresolved (`allowsPermanentStorage = false` enforced).
3. **Frankfurter Remains Disabled:**
   - `FrankfurterFxProvider` (`src/providers/frankfurter.provider.ts`) has `isConfigured = false` and `UNVERIFIED_DISABLED` due to unverified central-bank data rights. Must remain disabled.
4. **Permanent Historical Storage Disabled:**
   - Both gold and FX permanent historical writes to PostgreSQL remain disabled in `PricingService`. Historical charts must not claim live/backfilled provider history until licensed.
5. **Retail Price Disclaimer:**
   - Local prices remain indicative spot+FX conversions (`disclaimerTextAr`, Footer notice) and must never be represented as guaranteed retail shop prices.

---

## 14. Recommended Production Deployment Architecture

```text
[ Visitors (SA / Arab Markets) ]
              │ HTTPS (TLS 1.3 + HSTS + WAF + Rate Limiting)
              ▼
    [ Cloudflare DNS & CDN ]
      ├── Static Assets (/_next/static) -> Edge Cached
      └── Dynamic Pages & /api/*        -> Origin
              │
              ▼
    [ Hosting: Railway (Persistent Node.js) or Vercel Pro ]
      ├── Next.js 15 App Router + BFF (/api/prices/*)
      ├── Cron Scheduler ──(Bearer CRON_SECRET)──▶ /api/cron/refresh
      │
      ├──▶ [ Upstash Redis (Production, rediss:// TLS) ]
      │      ├── production:gold:prices:<country> (60s TTL + stale:)
      │      └── production:fx:usd:rates (12h TTL + stale:)
      │
      ├──▶ [ Supabase PostgreSQL 17 (Production, PgBouncer + SSL) ]
      │      ├── Operational tables: provider_health, anomaly_events
      │      └── Historical tables: GATED OFF until written licensing
      │
      └──▶ [ External Providers (Server-Side Only) ]
             ├── gold-api.com (XAU/USD, x-api-key)
             └── ExchangeRate-API Open Access (USD FX, daily)
```

---

## 15. Proposed PHASE 6.1 Implementation Plan (For User Approval)

1. **CI/CD & Source Backup:** Add `.github/workflows/ci.yml` running `typecheck`, `lint`, non-network unit tests, and `build` (after authorizing GitHub remote setup).
2. **Cron Refresh Endpoint:** Implement `GET/POST /api/cron/refresh` protected by `CRON_SECRET`, using a Redis distributed lock, respecting `isGlobalGoldMarketClosed()`, and keeping `allowsPermanentStorage = false` intact.
3. **Security Hardening:** Add HSTS and CSP headers to `next.config.mjs`, add `/api/*` rate limiting (Cloudflare or `src/middleware.ts`), sanitize 500 error responses in `src/app/api/*`, and optionally gate `/api/providers/health` details.
4. **Production Resource Provisioning:** Create dedicated Production Supabase (Pro recommended for PITR/backups) and Production Upstash Redis instances, run `npx prisma migrate deploy`, and configure `APP_ENV=production` + `CACHE_DRIVER=redis` in hosting secrets.
5. **Domain, TLS & Observability:** Configure `goldpriceplatform.com` DNS on Cloudflare, attach Sentry + UptimeRobot/BetterStack, and verify live production health gates before removing maintenance/noindex guards.

---

## 16. Explicit List of Unknowns and Evidence Gaps

1. **Domain Ownership & DNS:** Registrar, nameservers, and current DNS records for `goldpriceplatform.com` are unknown (not present in workspace).
2. **Live Staging DB/Redis Connectivity from Audit Sandbox:** `npx prisma migrate status` and live Redis tests could not connect externally due to sandbox network isolation (verified via Phase 5.2.2 and 5.2.4 reports instead).
3. **Hosting Account Availability:** Whether the user already has paid Vercel, Railway, Cloudflare, Sentry, or Supabase Pro accounts is unknown.
4. **Commercial Provider Responses:** Status of written licensing inquiries to `gold-api.com` (and backup providers) is unknown / pending.
5. **Expected Launch Traffic Volume:** Exact initial monthly pageview/API request targets are unconfirmed.

---

## Audit Integrity & Post-Audit Verification

- **Git Branch Before & After Audit:** `master` → `master`
- **Git Commit Before & After Audit:** `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9`) → unchanged
- **Working Tree Changes:** Only the single authorized deliverable `docs/PHASE_6_0_PRODUCTION_INFRASTRUCTURE_AUDIT.md` was created. Zero source, config, `.env`, Prisma, or test files were touched.
- **External Systems:** Zero modifications to DNS, hosting, PostgreSQL, Redis, or secrets; zero API calls or deployments; zero GitHub pushes.
