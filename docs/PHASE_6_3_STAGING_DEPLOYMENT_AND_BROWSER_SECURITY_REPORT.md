# PHASE 6.3 — Staging Deployment & Browser Security Verification Report

**Project:** Gold Price Platform

**Date:** 2026-11-27

**Branch / HEAD:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903`

**Scope:** Staging readiness, real-browser CSP & React hydration verification, live HTTP rate-limiting & Cron verification, Cloudflare/Railway origin security plan, licensing gates, and monitoring/recovery readiness.

**Safety Compliance:** No public deployment, no DNS changes, no paid resource purchases, no remote DB/Redis mutations, no permanent historical storage enabled, no git commit/push, and zero secrets exposed.

---

## A. Executive Verdict

**`READY WITH LIMITATIONS`**

All local application-level security controls—including **real-browser CSP nonce enforcement, React hydration without errors or CSP violations, live HTTP rate limiting, Cron authentication & locking, secret redaction, and licensing persistence gates**—passed direct verification against the production build (`next start`).

External staging infrastructure (Railway hosting, Cloudflare proxy/Transform Rules, and live remote Redis/Supabase staging re-probing in an online environment) remains pending external provisioning/configuration.

---

## B. Verification Matrix

| Area | Status | Summary of Findings |
|---|---|---|
| **Git Completeness** | **PARTIAL** | Working tree has 7 modified tracked files and 17 untracked files (`.github/workflows/ci.yml`, `src/middleware.ts`, `src/lib/security/*`, `src/lib/monitoring/logger.ts`, `src/domain/ingestion/cron-refresh.service.ts`, `src/app/api/cron/refresh/route.ts`, `tests/phase6_2_*.test.ts`, `docs/PHASE_6_*.md`). Must be committed before Railway/CI deployment. |
| **Infrastructure** | **PARTIAL** | Staging Supabase & Upstash env vars are configured locally in `.env` (previously verified in Phase 5.2; not re-probed due to offline sandbox). Railway, Cloudflare, Sentry, and UptimeRobot require external setup. |
| **Browser CSP** | **PASS** | Verified in Headless Chrome via CDP on `/`, `/sa`, and `/sa/calculators/gold` against `next start`. Zero `securitypolicyviolation` events; per-request nonces match all `<script>` tags (`24/24`, `42/42`, `30/30`); zero `unsafe-inline`/`unsafe-eval` in `script-src`; API CSP `default-src 'none'`. |
| **Hydration** | **PASS** | Verified in Headless Chrome via CDP: `document.readyState === 'complete'`, zero console errors, zero console warnings, zero uncaught exceptions, Arabic RTL content rendered, interactive calculator input (`50`) updated cleanly, in-page `fetch('/api/prices/status')` allowed by CSP. |
| **Rate Limiting** | **PASS** | Verified against running `next start`: `/api/prices/current` + `/api/prices/status` share `rl:prices:public` and enforce `429` + `Retry-After` after limit; `/api/prices/history` uses independent `rl:prices:history` key; `DEGRADED_LOCAL` bounded cap (`20`) verified in unit/integration tests. |
| **Redis** | **PARTIAL** | `RedisCacheAdapter` atomic Lua `incrementWithWindow` and `acquireLock`/`releaseLock` verified in code & offline-safe tests; live Upstash staging instance configured in `.env` but not re-probed in offline sandbox. |
| **Cron** | **PASS** | Verified against running `next start` (`POST /api/cron/refresh`): missing/wrong Bearer returns `401 UNAUTHORIZED` with no secret leakage; valid Bearer executes safely (`Cache-Control: no-store`); market-closed `forceFx=true` FX-only behavior verified in tests. |
| **Distributed Locks** | **PASS** | Ownership-aware atomic Lua compare-and-delete in `RedisCacheAdapter.releaseLock`, `acquireLock` (`SET NX EX`), `finally`-block release on errors verified in code, tests, and live `/api/cron/refresh` error path (`lockReleased: true`). |
| **Cloudflare** | **PARTIAL** | Application code (`extractClientIdentifier` fail-closed without `CLOUDFLARE_ORIGIN_SECRET` / `x-origin-verify`) verified PASS. External Cloudflare Transform Rule, Full (Strict) TLS, cache bypass, and WAF rules require external setup. |
| **Railway Origin** | **PARTIAL** | Application ready (`next build`, `next start`, `/api/providers/health`); Railway service creation and origin access restriction require external setup. |
| **Monitoring** | **PARTIAL** | Structured JSON logging + recursive secret redaction (`logger.ts`) and `/api/providers/health` verified PASS. Sentry and UptimeRobot require external setup. |
| **Backups** | **PARTIAL** | Operational DB schema (`prisma/schema.prisma`) and migration (`20261122000000_init_persistent_infrastructure`) validated; automated daily backups require Supabase Pro (for production) and external verification. |
| **Licensing** | **PASS** | `GoldApiComProvider.allowsPermanentStorage = false`, `ExchangeRateApiProvider.allowsPermanentStorage = false`, `FrankfurterFxProvider.isConfigured = false`, FX never labeled `LIVE`, and `"Rates By Exchange Rate API"` attribution verified in rendered `/sa` DOM. |
| **Persistence Restrictions** | **PASS** | `PricingService` lines 345–352 enforce dual gate (`activeProvider.allowsPermanentStorage !== false && fetchResult.providerName !== 'gold-api.com' && fxAllowsPermanentStorage`); zero permanent historical gold/FX writes occur. |

---

## C. Detailed Findings by Phase

### PHASE 6.3.0 — Preflight & Git Integrity
- **Branch / HEAD:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903`
- **Modified tracked files (7):**
  - `.env.example`
  - `src/app/api/prices/current/route.ts`
  - `src/app/api/prices/history/route.ts`
  - `src/app/api/prices/status/route.ts`
  - `src/app/layout.tsx`
  - `src/lib/cache/in-memory-cache.ts`
  - `src/lib/cache/redis-cache.ts`
- **Critical untracked files required for deployment baseline:**
  - `.github/workflows/ci.yml`
  - `src/middleware.ts`
  - `src/lib/security/headers.ts`
  - `src/lib/security/rate-limiter.ts`
  - `src/lib/monitoring/logger.ts`
  - `src/domain/ingestion/cron-refresh.service.ts`
  - `src/app/api/cron/refresh/route.ts`
  - `tests/phase6_2_production_readiness.test.ts`
  - `tests/phase6_2_4_rate_limiting_proxy_remediation.test.ts`
- **Git hygiene:** `.env` is excluded by `.gitignore` and untracked. `.env.example` contains placeholders only.

### PHASE 6.3.1 — Staging Infrastructure Readiness

| Component | Classification | Notes |
|---|---|---|
| Next.js App & Middleware | **Configured locally, not deployed** | Production build compiles cleanly; `ƒ Dynamic` SSR on all HTML routes; Middleware 34.9 kB. |
| Supabase PostgreSQL (Staging) | **Already configured in `.env` (not re-probed offline)** | `DATABASE_URL` (Transaction Pooler port `6543`, `?pgbouncer=true&sslmode=require`) + `DIRECT_URL` (Session port `5432`, `?sslmode=require`). |
| Upstash Redis (Staging) | **Already configured in `.env` (not re-probed offline)** | `REDIS_URL` (`rediss://` TLS) + `UPSTASH_REDIS_REST_URL` / `TOKEN`. |
| Railway Hosting | **Requires external setup** | Build: `npx prisma generate && npm run build`; Start: `npm run start`; Healthcheck: `/api/providers/health`. |
| Cloudflare (DNS / Proxy / TLS) | **Requires external setup** | Free tier sufficient initially; requires Transform Rule for `x-origin-verify` + Full (Strict) TLS. |
| Sentry & UptimeRobot | **Requires external setup** | Free developer tiers available; not yet wired. |
| Supabase Pro (Prod Backups) | **Requires a paid plan** | Staging Free tier pauses after 7 days inactivity and lacks automated daily backups; Production requires Pro (`$25/mo`). |
| Railway Pro (Native Cron) | **Requires a paid plan (optional for staging)** | Pro (`$20/mo`) required for native Railway Cron; staging can trigger `/api/cron/refresh` via authenticated external scheduler. |

### PHASE 6.3.2 — Real Browser CSP & Hydration Verification (Headless Chrome CDP)

Executed against `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3101` with `NODE_ENV=production`, `APP_ENV=staging`:

1. **HTTP & Nonce Synchronization:**
   - `/` → HTTP `200`, header nonce `kunl6xmo/f56rFWz+fJcHA==`, `24/24` `<script>` nonces matched.
   - `/sa` → HTTP `200`, header nonce `oa2RapKqJgFKx2EwV48nVg==`, `42/42` `<script>` nonces matched.
   - `/sa/calculators/gold` → HTTP `200`, header nonce `f63XwCd2sSPPDBUlLAaCgQ==`, `30/30` `<script>` nonces matched.
   - All 3 HTML requests generated distinct cryptographic nonces (`distinctNoncesAcrossRequests: true`).
   - `script-src` contains `'self' 'nonce-...' 'strict-dynamic'` — zero `'unsafe-inline'`, zero `'unsafe-eval'`.
   - API routes (`/api/prices/current?country=SA`, `/api/prices/status`, `/api/providers/health`, `/api/prices/history`) all returned `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`.
2. **Headless Chrome CDP Results:**
   - `/` → `readyState: complete`, `cspViolations: []`, `consoleErrors: []`, `consoleWarnings: []`, `exceptions: []`, Arabic rendered (`textLen: 4861`).
   - `/sa` → `readyState: complete`, `cspViolations: []`, `consoleErrors: []`, `consoleWarnings: []`, `exceptions: []`, `"Rates By Exchange Rate API"` footer attribution present, in-browser `fetch('/api/prices/status')` permitted by CSP (received HTTP `429` due to prior rate-limit test).
   - `/sa/calculators/gold` → `readyState: complete`, `cspViolations: []`, `consoleErrors: []`, `exceptions: []`, interactive calculator input updated cleanly (`valueAfter: "50"`).

### PHASE 6.3.3 & 6.3.4 — Rate Limiting, Redis & Cron Verification

- **Live HTTP Rate Limiting (`RATE_LIMIT_PUBLIC_MAX=5`, `RATE_LIMIT_HISTORY_MAX=3`):**
  - `/api/prices/status` returned `X-RateLimit-Limit: 5`, `X-RateLimit-Remaining: 2` after initial health probes.
  - `/api/prices/current?country=SA` hit HTTP `429` with `X-RateLimit-Limit: 5`, `X-RateLimit-Remaining: 0`, `Retry-After: 56` once the 5-request window was exhausted.
  - `/api/prices/history` remained independent (`rl:prices:history`), allowing 3 requests before returning HTTP `429` with `X-RateLimit-Limit: 3`, `X-RateLimit-Remaining: 0`, `Retry-After: 54`.
  - **Note on Redis:** Live Upstash staging Redis was not flushed or modified; `DEGRADED_LOCAL` bounded fallback and Redis recovery remain verified via `phase6_2_4_rate_limiting_proxy_remediation.test.ts` (24/24 passed).
- **Live HTTP Cron Verification (`POST /api/cron/refresh`):**
  - No `Authorization` header → HTTP `401` `{"success":false,"error":{"code":"UNAUTHORIZED","message":"Unauthorized"}}`.
  - Wrong `Bearer` token → HTTP `401` `{"success":false,"error":{"code":"UNAUTHORIZED","message":"Unauthorized"}}`.
  - Valid `Bearer` token (with providers disabled in isolated local run) → HTTP `503` with `lockReleased: true`, `error: "Scheduled refresh failed safely; see sanitized logs."` (zero secret leakage).

### PHASE 6.3.5 — Cloudflare and Railway Origin Security Plan

> [!IMPORTANT]
> Application-level `x-origin-verify` validation fails closed when `CLOUDFLARE_ORIGIN_SECRET` or `x-origin-verify` is missing/invalid, **but code alone cannot block direct-to-origin traffic**. Infrastructure-level origin restrictions are mandatory.

1. **Cloudflare Transform Rule (Request Header Modification):** Add `x-origin-verify: <CLOUDFLARE_ORIGIN_SECRET>` on all proxied requests to the origin.
2. **Origin Verification in App:** Set `TRUSTED_PROXY_PROVIDER=cloudflare` and `CLOUDFLARE_ORIGIN_SECRET` (≥ 32 random bytes) in Railway staging/production variables.
3. **Railway Origin Access Restrictions:** Restrict public direct access to the Railway service URL (use Cloudflare Tunnel `cloudflared`, Railway Private Networking + mTLS/authenticated origin pull, or IP allowlisting of Cloudflare's published IPv4/IPv6 ranges) so clients cannot bypass Cloudflare.
4. **Forwarded IP Trust:** Only `cf-connecting-ip` is trusted after `constantTimeSecretEqual()` succeeds on `x-origin-verify`. If `TRUSTED_PROXY_PROVIDER=railway` is used without Cloudflare, set `TRUSTED_PROXY_HOPS=1` (selects rightmost hop, ignoring spoofed leftmost `x-forwarded-for`).
5. **TLS Mode:** Set Cloudflare SSL/TLS to **Full (Strict)** with **Always Use HTTPS** enabled.
6. **API Caching Bypass:** Configure Cloudflare Cache Rule to **Bypass Cache** for `/api/*` (and `Cache Everything` for `/_next/static/*`).
7. **Edge Rate Limiting:** Add Cloudflare WAF rate-limiting rule on `/api/prices/*` as a first line of defense in front of the app's Redis rate limiter.
8. **Root / `www` Redirect:** Configure Cloudflare `301` Redirect Rule from `www.goldpriceplatform.com` → `https://goldpriceplatform.com`.

**Verification Tests After Provisioning:**
- Request via Cloudflare domain → succeeds (`cf-connecting-ip` isolated per user).
- Direct request to `*.up.railway.app` without `x-origin-verify` → blocked at network/edge (or bucketed into `untrusted-proxy-bucket` if reachable).
- Request with spoofed `cf-connecting-ip` or leftmost `x-forwarded-for` → ignored.

### PHASE 6.3.6 — Licensing & Data Persistence Gate

- `GoldApiComProvider.allowsPermanentStorage` = `false` (`src/providers/gold-api-com.provider.ts:53`)
- `ExchangeRateApiProvider.allowsPermanentStorage` = `false` (`src/providers/exchangerate-api.provider.ts:37`)
- `FrankfurterFxProvider.isConfigured` = `false`, `licensingStatus` = `'UNVERIFIED_DISABLED'` (`src/providers/frankfurter.provider.ts:17-19`)
- `deriveFxFreshnessStatus()` never returns `'LIVE'` (`src/domain/fx/fx-service.ts:40-61`)
- `PricingService` dual persistence gate (`src/domain/pricing/pricing-service.ts:345-352`) blocks `saveSnapshot()` and `saveRecord()`.
- Footer attribution (`"Rates By Exchange Rate API"` → `https://www.exchangerate-api.com`) verified in rendered `/sa` DOM.

### PHASE 6.3.7 — Monitoring, Backups & Recovery Checklist

- **App & Provider Health:** `GET /api/providers/health` returns HTTP `200` with per-provider status (`gold-api.com`, `GoldAPI.io`, `Metals-API`, `ExchangeRate-API`, `Frankfurter`).
- **Log Redaction:** `src/lib/monitoring/logger.ts` recursively redacts DB/Redis URLs, Bearer/Basic tokens, `x-api-key`, `x-origin-verify`, `Error` stacks, circular refs, and all env secrets.
- **Recovery Checklist:**
  1. **Redis Outage:** App automatically degrades to `DEGRADED_LOCAL` (cap `20` req/window per instance); restore Upstash Redis and verify `backend: 'REDIS'` resumes automatically.
  2. **Database Recovery:** Restore from Supabase automated daily backup (`npx prisma migrate status` to verify schema `20261122000000_init_persistent_infrastructure`).
  3. **Cron Failure:** Check sanitized JSON logs for `ingestion_job_failure`; verify lock auto-expires (`TTL 45s`) or was released in `finally`.

---

## D. Outstanding Actions

1. **Local code changes required:** None for security remediation; **Git commit** of the 7 modified + 17 untracked Phase 6.2/6.3 files is required before deploying to Railway/CI.
2. **External configuration required:**
   - Provision Railway staging service & set env vars (`APP_ENV=staging`, `CACHE_DRIVER=redis`, `CRON_SECRET`, `TRUSTED_PROXY_PROVIDER`, etc.).
   - Configure Cloudflare DNS, Full (Strict) TLS, Transform Rule (`x-origin-verify`), `/api/*` cache bypass, and origin IP/tunnel restriction.
   - Configure Sentry DSN & UptimeRobot monitor on `/api/providers/health` and `/sa`.
3. **Paid services requiring approval:**
   - Railway Pro (`$20/mo`) for native Cron & 30-day logs (for production).
   - Supabase Pro (`$25/mo`) for automated daily backups & no inactivity pause (for production).
   - Upstash Redis PAYG/Fixed for production.
4. **Licensing confirmation required:**
   - Written commercial & storage confirmation from `gold-api.com` and permanent-storage confirmation from `ExchangeRate-API` remain required before enabling historical DB writes or commercial production launch.
5. **Tests requiring real staging infrastructure:**
   - End-to-end staging smoke test against live Railway + Cloudflare + Upstash Redis + Supabase PostgreSQL (`phase5_2_3`, `phase5_2_4`, and Cloudflare `x-origin-verify` bypass test).

---

## E. Next Phase Recommendation

**Smallest safe next step:**
1. Review and **commit** the audited Phase 6.2 / 6.3 baseline on `master` (or a `staging` branch).
2. Provision the **Staging** Railway service + Cloudflare proxy rules (using the existing Staging Supabase & Upstash Redis) and run the live staging smoke test (including `x-origin-verify` origin verification and `REDIS` rate-limit verification).
3. Do **not** launch public production until external infrastructure, live staging verification, and written provider licensing confirmations are complete.
