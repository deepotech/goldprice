# PHASE 5.3.1 — `gold-api.com` Primary Provider Integration Report

**Date:** 2026-11-25  
**Branch:** `master`  
**Selected Provider:** `gold-api.com` (`https://gold-api.com/`, distinct from `goldapi.io`)  
**Live API Test Performed:** **No** (all automated tests use mocked HTTP responses; no live requests sent)

---

## 1. Official API Documentation & Verified Contract

- **Official Documentation Sources:**
  - `https://gold-api.com/`
  - `https://gold-api.com/docs`
  - `https://gold-api.com/terms`
- **Verified Endpoint:** `GET https://api.gold-api.com/price/XAU`
- **Authentication Method:** Server-side `x-api-key` HTTP header read from `GOLD_API_COM_API_KEY` (or alias `GOLD_API_COM_KEY`).
  - *Note:* `gold-api.com/docs` documents keyless access on free real-time `/price/XAU` and `x-api-key` header authentication for restricted/Pro/history endpoints. In this integration, `GoldApiComProvider` requires `GOLD_API_COM_API_KEY` (or `GOLD_API_COM_KEY`) and sends `x-api-key` on every server-side request so missing/invalid credentials fail closed (`NOT_CONFIGURED` / `AUTH_FAILED`).
- **Rate Limits & Update Frequency:** Real-time pricing endpoint documented as unlimited requests on Free/Pro tiers; exact upstream refresh cadence and XAU provenance remain **unresolved** pending written provider confirmation.
- **Verified Response Schema (`goldApiComResponseSchema` in `src/providers/schemas.ts`):**
  ```json
  {
    "currency": "USD",
    "currencySymbol": "$",
    "exchangeRate": 1,
    "name": "Gold",
    "price": 3539,
    "symbol": "XAU",
    "updatedAt": "2025-..."
  }
  ```

---

## 2. Environment Variable & Security Controls

- **Server-Side Environment Variable:** `GOLD_API_COM_API_KEY` (with alias `GOLD_API_COM_KEY`), documented as an empty placeholder in `.env.example`.
- **Distinct from `goldapi.io`:** `GoldAPIProvider` (`GOLDAPI_API_KEY` / `GOLDAPI_KEY`) remains untouched and separate.
- **Security Guarantees:**
  - Server-side `fetch` only (`src/providers/gold-api-com.provider.ts`).
  - Never exposed to browser JavaScript or Next.js `NEXT_PUBLIC_*` variables.
  - `.gitignore` excludes `.env` and `.env*.local`.
  - `redactProviderSecret()` strips any occurrence of the API key or `x-api-key` value from error messages and `lastError` health state.
  - `/api/providers/health` returns operational metadata only, never credentials.

---

## 3. Adapter Architecture, Validation & Freshness Policy

- **Adapter:** `GoldApiComProvider` (`src/providers/gold-api-com.provider.ts`) implementing `IGoldPriceProvider`.
- **Timeout & Retries:** `AbortController` timeout (default `5000ms`); retries transient `5xx` and network errors only (`maxRetries = 1`, capped at `2`); zero retries on `401`/`403`, `429`, `4xx`, `AbortError`, or schema errors.
- **Validation & Normalization:**
  - Strict Zod schema validation (`goldApiComResponseSchema`).
  - Symbol normalized and enforced as `XAU` (Troy Ounce); currency enforced as `USD`.
  - Decimal-safe normalization via `roundHalfUp(validated.price, 8)`.
  - `updatedAt` parsed as ISO-8601; unparseable or future timestamps (`> 120s`) rejected with `INVALID_RESPONSE`.
- **Freshness & Data Quality:**
  - Integrates with `validateCandidateTick` and `deriveDataFreshnessStatus` (`LIVE` ≤ 120s, `DELAYED` 121s–1800s, `STALE` > 1800s, `MARKET_CLOSED`, `PROVIDER_ERROR`, `UNAVAILABLE`, `SIMULATED`).
  - No fabricated fallback prices; errors never silently become `LIVE`.
- **BFF & Caching:**
  - Wired as primary provider in `PricingService` (`src/domain/pricing/pricing-service.ts`), `LivePriceIngestionService` (`src/domain/ingestion/live-price-ingestion.service.ts`), and `/api/providers/health` (`src/app/api/providers/health/route.ts`).
  - Operational cache uses environment-isolated keys with 60s TTL; browser clients never call `gold-api.com` directly.

---

## 4. Historical Storage — Licensing Gate

- **Status:** **BLOCKED / DISABLED BY DESIGN** for `gold-api.com`.
- `GoldApiComProvider` sets `allowsPermanentStorage = false`.
- Both `PricingService.getCurrentPrices()` and `LivePriceIngestionService.ingestPrices()` check `allowsPermanentStorage !== false && providerName !== 'gold-api.com'` before calling `snapshotRepo.saveSnapshot()` or `historyRepo.saveRecord()`.
- Temporary operational caching (60s TTL) remains active; permanent PostgreSQL historical ingestion and backfilling from `gold-api.com` remain disabled until written confirmation of database storage and post-cancellation retention rights is obtained.

---

## 5. Automated Test & Quality Gate Results

All automated tests use mocked HTTP responses (zero live `gold-api.com` API calls):

| Gate | Command | Result |
|---|---|---|
| Full Test Suite | `npm test` | **22/22 files, 295/295 tests passed** (includes 15 new tests in `tests/phase5_3_1_gold_api_com_integration.test.ts`) |
| TypeScript | `npm run typecheck` | **Exit 0** (0 errors) |
| ESLint | `npm run lint` | **Exit 0** (0 warnings/errors) |
| Production Build | `npm run build` | **Exit 0** (21/21 routes built) |

---

## 6. Remaining Production Blockers

1. **Written Licensing Confirmation (`gold-api.com`):** Permanent PostgreSQL storage, post-cancellation retention, internal BFF `/api/prices/*` confirmation, ad/affiliate confirmation, and upstream `XAU` provenance remain `WRITTEN CONFIRMATION REQUIRED` (draft ready in `docs/provider-inquiries/GOLD_API_INQUIRY.md`).
2. **Live Staging Verification:** Not yet executed against the live `gold-api.com` endpoint with the user's local credential.
3. **FX Live Provider:** Multi-currency Arab expansion beyond the pegged `SAR` rate still requires FX adapter integration (Frankfurter v2 / ExchangeRate-API Open Access).
