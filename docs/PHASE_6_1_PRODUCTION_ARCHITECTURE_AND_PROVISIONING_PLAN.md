# PHASE 6.1 — Production Architecture & Provisioning Plan

**Project:** Gold Price Platform

**Date:** 2026-11-26

**Status:** Planning & Verification Only (No provisioning, no code changes, no deployment)

**Git Baseline:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9`)

**Approved Preliminary Architecture:** Railway (Next.js persistent Node.js) + Supabase PostgreSQL (Prod) + Upstash Redis (Prod) + Cloudflare (DNS/TLS/CDN/WAF)

> [!IMPORTANT]
> This phase produces a provisioning and implementation plan **only**. It does **not** authorize creating accounts, purchasing subscriptions, provisioning resources, modifying DNS, deploying, or lifting any licensing gate.

---

## 1. Executive Summary

- **[VERIFIED]** The codebase on `master` (`ff1c1b9`) is technically complete through PHASE 5.3.3, with `PHASE 6.0` audit report present at `docs/PHASE_6_0_PRODUCTION_INFRASTRUCTURE_AUDIT.md`.
- **[RECOMMENDATION]** Deploy a **single persistent Railway Next.js service** (on Railway **Pro**, `$20/mo` with `$20` usage credit) behind **Cloudflare** (Free plan initially, Full Strict TLS), backed by a dedicated **Supabase Pro** (`$25/mo`) PostgreSQL 17 database and a dedicated **Upstash Redis** (Pay-As-You-Go, `~$0–$2/mo` initial, or Fixed `$10/mo` for predictable high-command workloads).
- **[RECOMMENDATION]** For initial scheduled ingestion, use **an authenticated internal cron endpoint** (`/api/cron/refresh` protected by `CRON_SECRET` + Redis lock) triggered by **Railway Cron** (on Railway Pro) or an external scheduler, calling `PricingService.getCurrentPrices({ bypassCache: true })` / updated `LivePriceIngestionService` so visitors never trigger upstream calls.
- **[BLOCKED]** Production commercial launch remains **legally blocked** pending written licensing confirmations from `gold-api.com` (commercial/BFF/ad-monetization/storage/upstream provenance) and permanent-storage confirmation from `ExchangeRate-API`. All `allowsPermanentStorage = false` gates remain strictly enforced.

---

## 2. Verified Project Baseline

| Item | Status | Evidence |
|---|---|---|
| Git branch & HEAD | **VERIFIED** | `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9` in history) |
| Working tree | **VERIFIED** | Only `?? docs/PHASE_6_0_PRODUCTION_INFRASTRUCTURE_AUDIT.md` untracked; zero modified source/config files |
| Runtime & Packages | **VERIFIED** | `package.json`: Next.js `^15.1.7` (installed `15.5.29`), React `^19.0.0`, Prisma `^6.4.1`, `ioredis` `^6.0.0`, `zod` `^3.24.2`, Node `v24.20.0`, npm `11.5.1` |
| Next.js Config | **VERIFIED** | `next.config.mjs`: `reactStrictMode: true`, `poweredByHeader: false`, security headers (`X-DNS-Prefetch-Control`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`); missing HSTS & CSP |
| Prisma Config | **VERIFIED** | `prisma/schema.prisma`: PostgreSQL, `url = env("DATABASE_URL")`, `directUrl = env("DIRECT_URL")`, 5 tables, 1 migration (`20261122000000_init_persistent_infrastructure`) |
| Redis Adapter | **VERIFIED** | `src/lib/cache/redis-cache.ts`: `ioredis` TCP/TLS (`connectTimeout: 3000`, `maxRetriesPerRequest: 2`, `retryStrategy` 3x), `stale:` backup keys, `clearNamespace()` using `SCAN`+`DEL`, `clear()` disabled without owned namespace |
| Environment Guard | **VERIFIED** | `src/domain/environment/environment-guard.ts`: `resolveCurrentEnvironment()`, `buildIsolatedCacheKey()`, `assertSimulationAllowed()` (throws `403` in `PRODUCTION`) |
| Ingestion & Pricing | **VERIFIED** | `PricingService` (`src/domain/pricing/pricing-service.ts`) integrates `GoldApiComProvider` + `FxService` + `allowsPermanentStorage` gate. `LivePriceIngestionService` (`src/domain/ingestion/live-price-ingestion.service.ts`) still uses SAR-only `calculateSaudiGoldPrices()` and has no cron route wired yet. |
| API Routes | **VERIFIED** | `src/app/api/prices/{current,history,status}/route.ts` and `src/app/api/providers/health/route.ts` |

---

## 3. Railway Hosting Design

**Sources consulted (2026-11-26):** Railway official pricing & docs (`railway.com/pricing`, `docs.railway.com` — Hobby vs. Pro, Cron jobs, Healthchecks).

### 3.1 Plan & Runtime Configuration
- **[VERIFIED]** Railway uses usage-based billing where the monthly fee acts as usage credit:
  - **Hobby:** `$5/mo` (includes `$5` credit), 7-day logs, up to 2 custom domains, 99.9% uptime target; native Cron jobs are restricted/unavailable on lower tiers.
  - **Pro:** `$20/mo` (includes `$20` credit), 30-day logs, up to 20 custom domains, 99.99% uptime target, up to **100 native Cron jobs per project**.
  - **Metering rates beyond credit:** CPU `~$20/vCPU/mo` (`$0.00000772/vCPU-sec`), RAM `~$10/GB/mo` (`$0.00000386/GB-sec`), Egress `$0.05/GB`.
- **[RECOMMENDATION]** Use **Railway Pro (`$20/mo`)** for commercial production due to 99.99% target, 30-day logs, and native Cron support (Hobby `$5/mo` is acceptable only for minimum-cost initial validation if using an external cron trigger).
- **[RECOMMENDATION]** Service configuration:
  - **Node.js Runtime:** Node `22 LTS` or `24` (matching local `v24.20.0`).
  - **Build Command:** `npx prisma generate && npm run build`
  - **Start Command:** `npm run start` (`next start -p $PORT`)
  - **Healthcheck (`railway.json`):** `healthcheckPath: "/api/providers/health"`, `healthcheckTimeout: 30` (returns HTTP `200` for zero-downtime deployment swaps).
  - **Persistent Volume:** **Do NOT attach a Railway Volume** (stateless app; attaching a volume disables zero-downtime rolling deploys per Railway docs).
  - **Restart & Rollback:** Restart policy `ON_FAILURE` (max retries `3–5`); Railway supports instant 1-click deployment rollbacks in dashboard.
  - **Custom Domain & TLS:** Railway provisions Let's Encrypt TLS for custom domains; when behind Cloudflare Full (Strict), install a valid origin cert or use Railway's managed TLS.

### 3.2 Layout Comparison: Option A vs. Option B

| Criterion | Option A: Single Railway Service (Next.js + Authenticated Cron Endpoint) | Option B: Two Railway Services (Next.js Web + Separate Background Worker) |
|---|---|---|
| **Architecture** | 1 persistent Next.js container serving UI + `/api/*` + `/api/cron/refresh`, triggered by Railway Cron (or external cron). | 1 Next.js container + 1 standalone Node.js worker process running an internal timer/queue. |
| **Shared In-Memory State** | `inFlightRequests` & `lastKnownValidTick` live in the exact same process serving visitors. | Worker and Web run in separate processes; Web relies 100% on Redis for fresh data. |
| **Operational Complexity** | **Low** — 1 build, 1 deployment pipeline, 1 set of logs, 1 healthcheck. | **Medium** — 2 builds/deploys, shared TypeScript entrypoint tooling (`tsx`/build script) needed for worker. |
| **Cost** | **Lower** — single container footprint (`~$3–$8/mo` actual compute, well within `$20` Pro credit). | **Higher** — 2 always-on containers consuming RAM/CPU. |

- **[RECOMMENDATION]** **Choose Option A (Single Railway Service + Authenticated Cron Endpoint)** for initial production launch. Because gold refresh is lightweight (1 HTTP call every 1–5 min) and FX refresh is once every 12 hours, a separate always-on worker container adds unnecessary complexity and cost.

---

## 4. Supabase Production Database Design

**Sources consulted (2026-11-26):** Supabase official pricing & backup docs (`supabase.com/pricing`, `supabase.com/docs/guides/platform/backups`).

- **[VERIFIED]** Plans & Limits:
  - **Free (`$0/mo`):** 500 MB disk, 500 MB RAM, 5 GB egress, **pauses after 1 week of inactivity**, **no automated backups**. *(Unsuitable for commercial production).*
  - **Pro (`$25/mo`):** Includes `$10/mo` compute credit (covers 1 **Micro** instance: 1 GB RAM, **60 direct connections / 200 pooler connections**), 8 GB disk (`$0.125/GB` overage), 250 GB egress (`$0.09/GB` overage), **automated daily backups (7-day retention)**.
  - **PITR Add-on (Pro+):** `~$100/mo` (7-day retention, `~$0.137/hr`), `~$200/mo` (14-day), `~$400/mo` (28-day).
- **[RECOMMENDATION]** **Supabase Pro (`$25/mo`) with Micro compute** in **AWS `eu-west-1` (Ireland)** or **`me-central-1` / closest EU region** matching Railway's EU/MENA placement, completely isolated from staging project `opgarneuzabegfircgqc`.
- **[RECOMMENDATION]** Connection Strategy for Railway + Prisma:
  - `DATABASE_URL`: Supabase **Transaction Pooler (PgBouncer, port `6543`)** with `?pgbouncer=true&sslmode=require&connection_limit=10`. *(Note: Prisma transaction pooling requires `?pgbouncer=true` to disable prepared statements).*
  - `DIRECT_URL`: Supabase **Direct / Session connection (port `5432`)** with `?sslmode=require`, used exclusively by `npx prisma migrate deploy`.
- **[BLOCKED / PRESERVED]** Permanent gold and FX historical writes (`price_snapshots`, `historical_prices`) remain **disabled** via `allowsPermanentStorage = false` in `PricingService` and `LivePriceIngestionService`. Only `provider_health` and `anomaly_events` are written operationally.

---

## 5. Upstash Production Redis Design

**Sources consulted (2026-11-26):** Upstash official pricing & docs (`upstash.com/pricing`).

- **[VERIFIED]** Plans & Limits:
  - **Free (`$0/mo`):** 250 MB, 500K commands/mo, 10 GB bandwidth, 10,000 cmd/sec, 1 DB per account.
  - **Pay-As-You-Go (PAYG):** `$0.20` per 100K commands, `$0.25/GB` storage (first 1 GB free), 200 GB bandwidth free (`$0.03/GB` after), up to 100 GB, configurable monthly spend cap.
  - **Fixed (`$10/mo`+):** 250 MB / 50 GB bandwidth / unlimited commands (up to 10,000 cmd/sec).
- **[RECOMMENDATION]** Start on **Upstash Pay-As-You-Go** (dedicated production DB, separate from staging `quiet-starfish-159263.upstash.io`), co-located in the **same AWS region as Railway & Supabase** (`eu-west-1`) to minimize TCP/TLS RTT. Expected command volume with 60s gold cache + 12h FX cache is `<200K–500K` commands/mo (`~$0.40–$1.00/mo`). Upgrade to **Fixed `$10/mo`** if traffic/command volume grows past ~5M commands/mo.
- **[VERIFIED / RECOMMENDATION]** Connectivity & Safety:
  - Uses `rediss://` TLS on port `6379` via existing `ioredis` `RedisCacheAdapter` (`CACHE_DRIVER=redis`).
  - **Eviction:** Configure `noeviction` or `volatile-lru` (since <50 keys exist, memory is <1 MB).
  - **Scoped Clearing:** `clear()` remains blocked without an explicit `ownedNamespace`; only `clearNamespace()` (`SCAN` + batched `DEL`) is permitted. `FLUSHDB` / `FLUSHALL` remain strictly prohibited.

### Environment Isolation Matrix

| Environment | Hosting | PostgreSQL | Redis Prefix |
|---|---|---|---|
| **Development** | Local `localhost:3000` | Local Docker / memory repos | `development:<key>` (or `memory` driver) |
| **Staging** | Local / Staging server | Supabase `opgarneuzabegfircgqc` | `staging:<key>` (Upstash `quiet-starfish-159263`) |
| **Production** | Railway Pro (Prod project) | **New** Supabase Pro Prod project | `production:<key>` (**New** Upstash Prod DB) |

---

## 6. Cloudflare Architecture

**Sources consulted (2026-11-26):** Cloudflare official pricing & SSL/WAF/Rate Limiting docs (`cloudflare.com/plans`, `developers.cloudflare.com`).

- **[UNKNOWN]** Actual domain registration, registrar, and Cloudflare account ownership for `goldpriceplatform.com` (only present as a configured canonical string in `layout.tsx`, `sitemap.ts`, `robots.ts`). Must be verified by the user before DNS changes.
- **[RECOMMENDATION]** **Cloudflare Free Plan (`$0/mo`)** initially (upgrade to **Pro `$20/mo`** when Managed OWASP WAF rulesets and 10 granular rate-limiting rules are needed):
  - **DNS:** Proxied (Orange Cloud) `A`/`CNAME` records for `@` (`goldpriceplatform.com`) and `www` pointing to Railway custom domain target; `301` Page/Redirect Rule `www` → `https://goldpriceplatform.com`.
  - **TLS Mode:** **Full (Strict)** with Always Use HTTPS enabled, validating Railway's origin certificate (or Cloudflare Origin CA cert).
  - **WAF & Rate Limiting:** Free tier provides 1 IP-based rate-limiting rule (e.g., protect `/api/prices/*` against burst scraping) and 5 custom security rules + automatic DDoS mitigation.
  - **CDN Caching Rules:**
    - `/_next/static/*`: Cache Everything, immutable.
    - `/api/*`: **Bypass Cache** (ensures `LIVE`/`DELAYED`/`STALE`/`MARKET_CLOSED` statuses and `403` simulation guards are never served stale from edge CDN).
  - **Security Headers (in `next.config.mjs` or Cloudflare Transform Rules):** Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` (only after Full Strict TLS is verified) and a tested `Content-Security-Policy` (CSP).

---

## 7. Development / Staging / Production Environment Separation

| Dimension | Development | Staging | Production (Proposed) |
|---|---|---|---|
| **Hosting** | Local machine (`next dev`) | Local / Staging test runner | Railway Pro (`next start`) |
| **PostgreSQL** | Local / In-Memory | Supabase Staging (`opgarneuzabegfircgqc`) | New Supabase Pro Prod |
| **Redis** | `CACHE_DRIVER=memory` | Upstash Staging (`quiet-starfish-159263`) | New Upstash Prod (`CACHE_DRIVER=redis`) |
| **Gold Provider** | Simulated fixtures (or dev key) | `gold-api.com` (staging key) | `gold-api.com` (**separate prod key**) |
| **FX Provider** | Mocked / Open Access | `ExchangeRate-API` Open Access | `ExchangeRate-API` Open Access |
| **`APP_ENV`** | `development` | `staging` | `production` (`simulate=true` → `403`) |
| **Logging** | Console / verbose | Console | Structured JSON logs (no secrets) |
| **Secrets Mgmt** | `.env` (gitignored) | `.env` (gitignored) | Railway Encrypted Variables only |

**Anti-Contamination Rules:**
1. Staging and Production must use **separate** Supabase projects, Upstash databases, and `gold-api.com` API keys.
2. `APP_ENV=production` is mandatory in Railway Production so `assertSimulationAllowed()` fails closed (`403`).
3. Never copy `.env` directly into Railway Production; set each variable explicitly in Railway's Production environment.

---

## 8. Scheduled Ingestion Architecture

- **[VERIFIED]** Current gap: `PricingService` refreshes on-demand on cache miss (60s gold TTL, 12h FX TTL), while `LivePriceIngestionService` (`src/domain/ingestion/live-price-ingestion.service.ts`) is not wired to any cron endpoint and still uses SAR-only `calculateSaudiGoldPrices()`.
- **[RECOMMENDATION]** **Option 3: Authenticated Scheduled Endpoint (`/api/cron/refresh`) triggered by Railway Cron** (simplest reliable architecture):
  - **Endpoint:** `POST /api/cron/refresh` (or `GET`) verifying `Authorization: Bearer <CRON_SECRET>` using `crypto.timingSafeEqual`.
  - **Concurrency Guard:** Acquire a short Redis distributed lock (`SET production:lock:cron:refresh 1 NX EX 45`) + existing in-flight coalescing so duplicate runs are skipped cleanly.
  - **Gold Refresh Schedule:** Every **2–5 minutes** during open market hours; skip upstream gold fetch when `isGlobalGoldMarketClosed()` is `true` (Friday 21:00 London → Sunday 22:00 London), preserving `MARKET_CLOSED` status.
  - **FX Refresh Schedule:** Every **12 hours** (`43200`s TTL) via `FxService.getRate()` (aligns with daily ExchangeRate-API cadence; daily FX remains labeled `DELAYED` or `STALE`, **never `LIVE`**).
  - **Failure & Missed Run Handling:** Retries and `5000ms` `AbortController` timeouts remain unchanged; if a cron run fails or is missed, `RedisCacheAdapter.getStale()` serves the `stale:` backup with `PROVIDER_ERROR` / `STALE` status.
  - **Why not a separate worker:** No continuous queue (BullMQ) is needed for 1 gold call every 2–5 min and 1 FX call every 12h.

---

## 9. Security and Observability Plan

| Control / Alert | Implementation Plan | Tier / Cost |
|---|---|---|
| **HSTS** | Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` in `next.config.mjs` (after Cloudflare Full Strict TLS verified). | Free |
| **CSP** | Add `Content-Security-Policy` header in `next.config.mjs` (initially `Content-Security-Policy-Report-Only` to avoid breaking Next.js inline scripts/styles, then enforce). | Free |
| **API Rate Limiting** | Cloudflare Free IP rate-limit rule on `/api/prices/*` + optional Redis sliding-window middleware in `src/middleware.ts`. | Free |
| **Cron Authentication** | `CRON_SECRET` (32+ byte random hex) checked via `timingSafeEqual` on `/api/cron/refresh`. | Free |
| **Health Endpoint Protection** | Keep `/api/providers/health` minimal for Railway healthchecks, or gate verbose `environment`/latency fields behind optional `HEALTH_SECRET`. | Free |
| **Structured Logs & Secret Mgmt** | JSON logger redacting keys via `redactProviderSecret()`; secrets stored only in Railway Variables. | Free |
| **Error Monitoring** | Sentry (`@sentry/nextjs`) Developer Free plan (5,000 events/mo). | Free (Team `$26/mo` later) |
| **Uptime & Alerts** | BetterStack / UptimeRobot Free monitoring `/sa` and `/api/providers/health` + webhook/email alerts for: provider failures (`consecutiveFailures >= 3`), `STALE`/`UNAVAILABLE` status, DB/Redis outage, cron missed execution, and Railway deploy failures. | Free (BetterStack Paid `~$25/mo` optional) |

---

## 10. Backups and Disaster Recovery Plan

- **[VERIFIED]** Redis (`Upstash`) is an **ephemeral operational cache** — Redis persistence/backups are **not** equivalent to PostgreSQL backups and must never be treated as a system of record.
- **[RECOMMENDATION]** Targets for early-stage commercial platform:
  - **RTO (Recovery Time Objective):** `≤ 30 minutes`
  - **RPO (Recovery Point Objective):** `≤ 24 hours` (daily Supabase Pro automated backups; `≤ 1 hour` only if PITR `$100/mo` add-on is enabled later).
- **Procedures:**
  - **PostgreSQL Restore:** Restore from Supabase Pro daily snapshot (7-day retention) in dashboard, then verify `npx prisma migrate status`. Test quarterly by restoring to a temporary branch/staging DB.
  - **Redis Reconstruction:** Zero manual restore needed — deploy/restart app and trigger `/api/cron/refresh` (or wait 1 cache miss) to repopulate `production:gold:prices:*` and `production:fx:usd:rates`.
  - **Application Rollback:** Use Railway's 1-click deployment rollback to the previous healthy container image.
  - **Source & Secrets Recovery:** Push repository to a private GitHub remote (when authorized) and back up production secret keys in an offline encrypted password manager.

---

## 11. Monthly Cost Scenarios (Verified Official Pricing — Checked 2026-11-26)

> **Important:** All costs below are **infrastructure only**. Gold and FX API provider subscriptions are **excluded** (pending Phase 5.3.0.5 written licensing confirmations). Estimates are marked `[ESTIMATE]`.

### Scenario A — Minimum-Cost Initial Production (Low Traffic / Validation)
| Service | Plan / Configuration | Monthly Cost | Billing Assumptions |
|---|---|---|---|
| **Railway** | Hobby (`$5/mo` base includes `$5` usage credit) | `$5.00` **[VERIFIED]** | Single Next.js container (`< $5` compute/egress); external free cron needed (Hobby lacks full native cron) |
| **Supabase** | Pro (`$25/mo` includes `$10` Micro compute) *(Free `$0` pauses after 7d inactivity & has no backups — not recommended for prod)* | `$25.00` **[VERIFIED]** | 8 GB disk, 250 GB egress, daily backups (7d); no PITR |
| **Upstash** | Pay-As-You-Go (PAYG) | `$0.50 – $2.00` **[ESTIMATE]** | Based on `$0.20/100K` commands (`~250K–1M` cmds/mo), `< 1 GB` storage (`$0` first 1 GB) |
| **Cloudflare** | Free Plan | `$0.00` **[VERIFIED]** | DNS, Universal SSL, DDoS, 1 IP rate-limit rule |
| **Monitoring** | Sentry Free + UptimeRobot Free | `$0.00` **[VERIFIED]** | Within 5K errors/mo & 50 monitors |
| **Backups / Add-ons** | Included in Supabase Pro | `$0.00` **[VERIFIED]** | Daily snapshots (no PITR) |
| **Estimated Total** | | **`~$30.50 – $32.00 / mo`** | Excludes domain (`~$15/yr`) & data APIs |

### Scenario B — Balanced Production (**Recommended Initial Commercial Setup**)
| Service | Plan / Configuration | Monthly Cost | Billing Assumptions |
|---|---|---|---|
| **Railway** | Pro (`$20/mo` includes `$20` usage credit) | `$20.00` **[VERIFIED]** | Persistent Next.js container + native Railway Cron + 30d logs + 99.99% target; overage only if usage > `$20` |
| **Supabase** | Pro (`$25/mo` includes `$10` Micro compute) | `$25.00` **[VERIFIED]** | Dedicated prod DB, PgBouncer (`200` pooler), 7d daily backups |
| **Upstash** | Pay-As-You-Go (with spend cap) | `$1.00 – $5.00` **[ESTIMATE]** | `$0.20/100K` commands; switches to `$10/mo` Fixed if >5M cmds/mo |
| **Cloudflare** | Free Plan | `$0.00` **[VERIFIED]** | Full (Strict) TLS, basic WAF & 1 rate-limit rule |
| **Monitoring** | Sentry Free + BetterStack Free | `$0.00` **[VERIFIED]** | Uptime + error alerts |
| **Backups / Add-ons** | Included in Supabase Pro | `$0.00` **[VERIFIED]** | Daily snapshots |
| **Estimated Total** | | **`~$46.00 – $50.00 / mo`** | Fixed `$45` + usage-based Upstash (`$1–$5`) |

### Scenario C — Growth-Ready (High Traffic / Multi-Country Expansion)
| Service | Plan / Configuration | Monthly Cost | Billing Assumptions |
|---|---|---|---|
| **Railway** | Pro (`$20` base + extra CPU/RAM/egress) | `$35.00 – $60.00` **[ESTIMATE]** | Scaled replicas or higher RAM + `$0.05/GB` egress |
| **Supabase** | Pro (`$25`) + Small/Medium Compute (`$15–$60`) | `$40.00 – $85.00` **[ESTIMATE]** | Higher pooler/direct limits (400+ pooler) |
| **Upstash** | Fixed `250 MB` or `1 GB` Plan | `$10.00 – $30.00` **[ESTIMATE]** | Flat command pricing for high concurrency |
| **Cloudflare** | Pro Plan | `$20.00` **[VERIFIED]** | Managed OWASP WAF + 10 granular API rate-limit rules (lower if annual) |
| **Monitoring** | Sentry Team + BetterStack Paid | `$25.00 – $50.00` **[ESTIMATE]** | Higher event quotas & multi-channel paging |
| **Backups / Add-ons** | Supabase PITR (7-day retention) | `$100.00` **[VERIFIED]** | `~$0.137/hr` (`~$100/mo`) per project |
| **Estimated Total** | | **`~$230.00 – $345.00 / mo`** | With PITR; `~$130–$245/mo` without PITR |

**Official Pricing Sources Checked (2026-11-26):**
- Railway: `https://railway.com/pricing` & `https://docs.railway.com`
- Supabase: `https://supabase.com/pricing` & `https://supabase.com/docs/guides/platform/backups`
- Upstash: `https://upstash.com/pricing`
- Cloudflare: `https://www.cloudflare.com/plans/`

---

## 12. Recommended Initial Production Configuration

**[RECOMMENDATION]** **Scenario B (Balanced Production — `~$46–$50/mo` infra)**:
- **Railway Pro (`$20/mo`)** running 1 persistent Next.js container + native Railway Cron (`/api/cron/refresh`).
- **Supabase Pro (`$25/mo`)** with Micro compute in `eu-west-1` (PgBouncer `6543` + Direct `5432`, daily backups).
- **Upstash Redis PAYG (`~$1–$5/mo`)** in `eu-west-1` with monthly spend cap and `production:` key prefix.
- **Cloudflare Free (`$0/mo`)** in Full (Strict) TLS mode + 1 IP rate-limiting rule on `/api/prices/*`.
- **Sentry Free + BetterStack Free (`$0/mo`)** for error and uptime alerting.

This avoids the 7-day auto-pause and missing backups of Supabase Free, gives native Railway Cron without running a second worker container, and keeps variable overages capped.

---

## 13. Step-by-Step Proposed Provisioning Order *(Do Not Execute Yet)*

1. **Legal & Domain Verification:** Confirm `goldpriceplatform.com` registrar/ownership and obtain written `gold-api.com` licensing confirmations.
2. **Source Backup & CI:** Push `master` to a private GitHub repository and enable CI (`typecheck`, `lint`, `test`, `build`).
3. **Code Prep (PHASE 6.2):** Add `/api/cron/refresh` (`CRON_SECRET` + Redis lock), update `LivePriceIngestionService` (or wire `PricingService`) for multi-currency FX, add HSTS/CSP headers in `next.config.mjs`, and add API rate limiting.
4. **Provision Production Data Services:** Create new Production Supabase Pro project (`npx prisma migrate deploy`) and new Production Upstash Redis database (`rediss://`).
5. **Provision Railway Pro Service:** Connect private GitHub repo, configure all production environment variables (`APP_ENV=production`, `CACHE_DRIVER=redis`, etc.), verify `/api/providers/health` passes.
6. **Configure Cloudflare DNS & TLS:** Point `goldpriceplatform.com` + `www` to Railway, enable Full (Strict) TLS, `www` → root `301` redirect, API cache bypass, and rate limiting.
7. **Attach Monitoring & Final Smoke Verification:** Connect Sentry + UptimeRobot/BetterStack, verify `0` permanent DB writes (while `allowsPermanentStorage = false`), then authorize launch separately.

---

## 14. Risks, Dependencies, and Unknowns

1. **[UNKNOWN]** Domain ownership, registrar, and current DNS state of `goldpriceplatform.com`.
2. **[UNKNOWN]** Whether the user already holds active Railway, Supabase, Upstash, or Cloudflare accounts.
3. **[BLOCKED]** `gold-api.com` written confirmations (commercial/ad-monetized display, BFF use, upstream XAU provenance, permanent DB storage) and `ExchangeRate-API` permanent storage rights.
4. **[VERIFIED GAP]** `LivePriceIngestionService` is not yet multi-currency (`FxService`) aware and has no `/api/cron/refresh` route.
5. **[VERIFIED GAP]** No GitHub remote is configured locally; local workstation is currently a single point of failure for source code.

---

## 15. Actions Requiring Explicit User Approval Before Execution

Nothing below may proceed without explicit user authorization:
1. Purchasing/creating **Railway Pro**, **Supabase Pro**, **Upstash**, or **Cloudflare** accounts/projects.
2. Providing/confirming domain ownership and modifying DNS records for `goldpriceplatform.com`.
3. Creating a private GitHub remote and pushing `master`.
4. Authorizing **PHASE 6.2** code changes (cron endpoint, HSTS/CSP headers, rate limiting, `railway.json`).
5. Running `npx prisma migrate deploy` against a newly provisioned production database.
6. Sending written licensing inquiries to `gold-api.com` / FX providers.

---

## 16. Proposed PHASE 6.2 Implementation Plan *(Code & CI Readiness Only)*

Once approved by the user, PHASE 6.2 should implement (still without deploying or changing prod DNS):
1. Add `GET/POST /api/cron/refresh` with `CRON_SECRET` (`timingSafeEqual`), Redis distributed lock (`NX EX`), `isGlobalGoldMarketClosed()` awareness, and multi-currency refresh via `PricingService` + `FxService`.
2. Add `railway.json` (build/start/healthcheck configuration).
3. Update `next.config.mjs` with HSTS (conditional/ready for TLS) and CSP (`Report-Only` initially), plus `src/middleware.ts` rate limiting / API protection.
4. Update `.env.example` with `CRON_SECRET`, `FX_CACHE_TTL_SECONDS`, and `FX_PROVIDER_DISABLED`.
5. Add `.github/workflows/ci.yml` for automated `typecheck`, `lint`, `vitest`, and `build` verification, plus unit tests for `/api/cron/refresh` auth, lock coalescing, and `401` rejection.

---

## 17. Final Verification

- **Git Branch Before & After:** `master` → `master`
- **Git HEAD Before & After:** `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9`) → unchanged
- **Working-Tree Status Before & After:** `docs/PHASE_6_0_PRODUCTION_INFRASTRUCTURE_AUDIT.md` (untracked from Phase 6.0) + newly created `docs/PHASE_6_1_PRODUCTION_ARCHITECTURE_AND_PROVISIONING_PLAN.md`
- **Confirmations:** Zero source code or config files modified; zero accounts/services created; zero purchases or deployments executed; zero DNS, DB, Redis, or secret modifications; zero Git commits or GitHub pushes performed.
