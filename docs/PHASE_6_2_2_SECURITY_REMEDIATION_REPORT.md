# PHASE 6.2.2 — Security Remediation Report

**Project:** Gold Price Platform

**Date:** 2026-11-26

**Git Baseline:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9`)

**Status:** All 5 audit findings from `docs/PHASE_6_2_1_INDEPENDENT_SECURITY_AUDIT.md` resolved locally and verified (no commit, no push, no deploy).

---

## 1. Audit Findings & Resolutions

| # | Audit Finding (PHASE 6.2.1) | Resolution Implemented | Verification |
|---|---|---|---|
| **1** | **Client IP spoofing in `extractClientIdentifier()`** (`cf-connecting-ip` & leftmost `x-forwarded-for` trusted unconditionally) | Implemented explicit `TRUSTED_PROXY_PROVIDER` policy (`'none' \| 'cloudflare' \| 'railway' \| 'reverse_proxy'`). Default `'none'` ignores all client-supplied forwarding headers and uses `request.ip` or `'untrusted-proxy-bucket'`. `'cloudflare'` requires `x-origin-verify` constant-time match when `CLOUDFLARE_ORIGIN_SECRET` is set. `'railway'`/`'reverse_proxy'` reads the **rightmost** `TRUSTED_PROXY_HOPS`-th IP. | Unit tests in `tests/phase6_2_production_readiness.test.ts` |
| **2** | **Unbounded `InMemoryCacheAdapter` rate-limit store & silent prod degradation** | Added `maxKeys` cap (default `5000`, configurable via `RATE_LIMIT_MAX_IN_MEMORY_KEYS`) with expired-first then oldest eviction to `InMemoryCacheAdapter.incrementWithWindow()`. On Redis failure, `RateLimiter` degrades to a bounded local limiter (`DEGRADED_LOCAL`, capped at `min(maxRequests, 20)`) instead of unrestricted bypass, and logs `PROD_IN_MEMORY_RATE_LIMIT` if `APP_ENV=production` lacks Redis. | Unit tests for bounded eviction & `DEGRADED_LOCAL` blocking |
| **3** | **Static prerendering vs. per-request CSP nonce mismatch** | Updated `RootLayout` (`src/app/layout.tsx`) to `async` and read `await headers()` (`x-nonce`). This opts HTML routes into dynamic SSR per request so Next.js 15.5.29 attaches the middleware CSP `nonce` to all inline hydration `<script>` tags. | Verified live via `next start` HTTP probe on `/about`: `25/25` `<script>` tags matched CSP header nonce, `0` inline scripts without nonce, `hasUnsafeEvalInCsp: false`. |
| **4** | **`forceFx=true` during weekend gold market closure triggered gold fetch** | Updated `CronRefreshService.runRefresh()` (`src/domain/ingestion/cron-refresh.service.ts`) so `marketClosed && forceFx` calls **only** `this.fxService.getRate(...)` directly and never invokes `PricingService` or `GoldApiComProvider`. | Unit test verifying `goldFetch` called `0` times and `fxFetch` called `1` time on Saturday UTC. |
| **5** | **Non-recursive logger sanitization & incomplete env-key redaction** | Updated `src/lib/monitoring/logger.ts` with `sanitizeRecursive()` (nested objects, arrays, `Error` instances, `WeakSet` circular-reference guard, depth cap `8`) and env-key redaction across `GOLD_API_COM_API_KEY`, `GOLD_API_COM_KEY`, `GOLDAPI_API_KEY`, `GOLDAPI_KEY`, `METALS_API_KEY`, `EXCHANGERATE_API_KEY`, `CRON_SECRET`, `CLOUDFLARE_ORIGIN_SECRET`, `UPSTASH_REDIS_REST_TOKEN`, `x-origin-verify`, `Basic`, `Bearer`, and DB/Redis URLs. | Nested/circular/multi-secret unit test passing. |

---

## 2. Files Changed & Created

### Modified
- `src/lib/security/rate-limiter.ts` — Trusted proxy identity extraction (`TRUSTED_PROXY_PROVIDER`, `CLOUDFLARE_ORIGIN_SECRET`, rightmost `x-forwarded-for`), bounded `DEGRADED_LOCAL` fallback, `maxInMemoryKeys` cap.
- `src/lib/cache/in-memory-cache.ts` — Bounded `maxKeys` eviction in `incrementWithWindow()`.
- `src/app/layout.tsx` — Async `RootLayout` reading `headers()` (`x-nonce`) for per-request CSP nonce propagation.
- `src/domain/ingestion/cron-refresh.service.ts` — Isolated FX-only refresh when `isGlobalGoldMarketClosed()` is `true` and `forceFx=true`.
- `src/lib/monitoring/logger.ts` — Recursive sanitization + full provider/secret env-key redaction + circular guard.
- `.env.example` — Added `RATE_LIMIT_MAX_IN_MEMORY_KEYS`, `TRUSTED_PROXY_PROVIDER`, `TRUSTED_PROXY_HOPS`, `CLOUDFLARE_ORIGIN_SECRET`.
- `tests/phase6_2_production_readiness.test.ts` — Expanded from 15 to 19 tests covering all remediation cases.

### Created
- `docs/PHASE_6_2_2_SECURITY_REMEDIATION_REPORT.md` — This report.

*(All licensing & persistence gates — `allowsPermanentStorage = false` for gold and FX, `FrankfurterFxProvider` disabled, FX never labeled `LIVE` — remain untouched and enforced.)*

---

## 3. Verification Results (Observed)

| Check | Command | Result |
|---|---|---|
| Phase 6.2 + 6.2.2 Tests | `npx vitest run tests/phase6_2_production_readiness.test.ts` | ✅ **19/19 passed** |
| Offline-Safe Suite | `npx vitest run --exclude "**/phase5_2_3*" --exclude "**/phase5_2_4*" --exclude "**/phase5_2_5*"` | ✅ **21/21 files, 289/289 passed** |
| TypeScript | `npm run typecheck` | ✅ **Exit 0** |
| ESLint | `npm run lint` | ✅ **Exit 0** (0 warnings, 0 errors) |
| Prisma Schema | `npx prisma validate` | ✅ **Exit 0** |
| Production Build | `npm run build` | ✅ **Exit 0** (all HTML routes `ƒ Dynamic`, `/robots.txt` & `/sitemap.xml` `○ Static`, `Middleware 34.9 kB`) |
| Live HTTP CSP / Nonce Probe | `next start -p 3102` + Node `fetch` on `/about` & `/api/prices/status` | ✅ **HTTP 200**, `scriptNonceCount: 25`, `allScriptNoncesMatchHeader: true`, `inlineScriptsWithoutNonceCount: 0`, `hasUnsafeEvalInCsp: false`, `apiCsp: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"` |
| Git Diff Whitespace | `git diff --check` | ✅ **`GIT_DIFF_EXIT:0`** (zero whitespace errors) |
| Client Secret Scan | `NEXT_PUBLIC_` scan in `src/` | ✅ **0 matches** |

### Known Verification Limitation
- **Headless Browser Execution:** No headless browser (Playwright/Puppeteer) was run against the live `next start` server; therefore, client-side React hydration execution in a real DOM was **not** browser-tested in this phase. However, HTTP response inspection confirmed `25/25` `<script>` elements in the production HTML carry the exact CSP header `nonce`, with `0` un-nonced inline scripts.

---

## 4. CSP Rendering Strategy & Trade-Offs

- **Strategy:** `RootLayout` reads `x-nonce` via `await headers()`, opting HTML routes into dynamic SSR (`ƒ`) so Next.js 15.5.29 attaches the per-request middleware nonce to every hydration script.
- **Trade-off:** Static-content pages (`/about`, `/contact`, `/disclaimer`, `/methodology`, `/privacy`) are no longer statically prerendered (`○`) at build time; they render dynamically per request on the Railway Node.js server. Given low page-rendering cost and Cloudflare CDN caching (or short `s-maxage` if desired, though nonce pages should not be edge-cached with stale nonces), this trade-off is acceptable to maintain strict nonce-based `script-src` without `'unsafe-inline'`.

---

## 5. Trusted Proxy Assumptions & Remaining Limitations

- **Cloudflare → Railway:** In production, set `TRUSTED_PROXY_PROVIDER=cloudflare` and configure a Cloudflare Transform Rule adding `x-origin-verify: <CLOUDFLARE_ORIGIN_SECRET>` (matching Railway's `CLOUDFLARE_ORIGIN_SECRET` env var) so direct-to-origin requests cannot spoof `CF-Connecting-IP`.
- **Railway Direct (without Cloudflare):** Set `TRUSTED_PROXY_PROVIDER=railway` and `TRUSTED_PROXY_HOPS=1`.
- **Network-dependent staging tests (`phase5_2_3`, `phase5_2_4`, `phase5_2_5`):** Excluded from offline runs because they require live Supabase/Upstash connectivity.

---

## 6. Post-Remediation Git State

- **Git Branch & HEAD:** `master` @ `ff1c1b9913fac8ac6078b245c61b21e116e50903` (`ff1c1b9`)
- **Commit / Push / Deploy:** None performed.
