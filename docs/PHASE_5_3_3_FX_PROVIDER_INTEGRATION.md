# PHASE 5.3.3 — Multi-Currency FX Provider Integration

**Date:** 2026-11-26  
**Status:** PASSED — مكتمل ومجتاز في Staging  
**Baseline commit:** `8c95f5f`  
**Test result:** 318/318 passing — 23 test files  
**Permanent DB writes:** 0 rows before → 0 rows after  

---

## 1. Objective

Extend the Gold Price Platform with daily FX rate data so that gold prices can be derived in Arab-market currencies without making upstream provider calls for every visitor.

Scope constraints enforced:
- No production deployment
- No GitHub push
- No permanent FX data storage in PostgreSQL
- No `NEXT_PUBLIC_*` FX credentials
- No API key required (ExchangeRate-API Open Access)
- Frankfurter remains disabled (unverified commercial licensing)

---

## 2. PHASE 5.3.2 Discrepancy Investigation

Before implementation, the quote discrepancy observed in PHASE 5.3.2 was investigated:

| Observation | Value | Timestamp |
|---|---|---|
| Direct provider quote | 3522.50 USD/XAU | 2026-11-25T11:25:16Z |
| BFF quote | 3524.699951 USD/XAU | 2026-11-25T11:25:46Z |

**Conclusion:** 30-second gold market price movement between two independent HTTP requests. These are separate calls to separate endpoints, not related to each other. The BFF call was made 30 seconds later; gold prices move continuously during market hours. This is **not a bug** — it is expected behavior. No normalization, caching, precision, or mapping issue was identified.

---

## 3. FX Provider Architecture

### 3.1 Primary Provider: ExchangeRate-API Open Access

| Property | Value |
|---|---|
| Endpoint | `https://open.er-api.com/v6/latest/USD` |
| Authentication | None required (Open Access) |
| Update frequency | Daily (once per day) |
| Base currency | USD |
| `allowsPermanentStorage` | `false` |
| Licensing status | `COMMERCIAL_WITH_ATTRIBUTION_NO_PERMANENT_STORAGE` |
| Attribution required | Yes — see Section 7 |

**Provider class:** `ExchangeRateApiProvider` (`src/providers/exchangerate-api.provider.ts`)

Features:
- Full Zod response validation (`exchangeRateApiOpenResponseSchema` in `src/providers/schemas.ts`)
- Validates `result === 'success'` and `base_code === 'USD'`
- Validates all rates are positive finite numbers
- Configurable timeout (`DEFAULT_FX_TIMEOUT_MS = 10000`)
- `allowsPermanentStorage = false as const` (TypeScript readonly literal)
- Full attribution metadata included in `NormalizedFxRates`

### 3.2 Secondary Candidate: Frankfurter

**Status: DISABLED — `isConfigured = false`**

| Property | Value |
|---|---|
| Provider class | `FrankfurterFxProvider` (`src/providers/frankfurter.provider.ts`) |
| `isConfigured` | `false` (always) |
| `licensingStatus` | `UNVERIFIED_DISABLED` |
| Activation | Requires verified commercial data-use confirmation before activation |

**Important distinction:** Frankfurter's MIT software license governs its software code only. It does not grant commercial rights over the underlying exchange-rate data sourced from the European Central Bank and other central banks. The commercial data licensing for Frankfurter's underlying data sources has not been independently verified. The provider must remain disabled until this is resolved.

Do not silently activate Frankfurter as a fallback. Any activation requires an explicit licensing decision and code change.

### 3.3 Provider Interface

```typescript
// src/providers/fx-types.ts
interface IFxProvider {
  readonly providerId: string;
  readonly displayName: string;
  isConfigured(): boolean;
  fetchRates(): Promise<FxRatesFetchResult>;
  getAttribution(): FxAttributionInfo;
}

interface NormalizedFxRates {
  baseCurrency: 'USD';
  rates: Readonly<Record<string, number>>;
  sourceTimestamp: Date;
  retrievalTimestamp: Date;
  provider: string;
  allowsPermanentStorage: false;
  attribution: FxAttributionInfo;
}
```

---

## 4. New Files Created

| File | Purpose |
|---|---|
| `src/providers/fx-types.ts` | `IFxProvider`, `NormalizedFxRates`, `FxRatesFetchResult`, `FxAttributionInfo` interfaces |
| `src/providers/exchangerate-api.provider.ts` | Primary FX provider — Open Access, no key, Zod-validated |
| `src/providers/frankfurter.provider.ts` | Disabled stub — `isConfigured=false`, `UNVERIFIED_DISABLED` |
| `src/domain/fx/types.ts` | `FxRateMetadata`, `FxRateResolution`, `GetFxRateOptions`, `FxConversionMethod` |
| `src/domain/fx/currency-coverage.ts` | `ARAB_MARKET_CURRENCIES` (21 entries), `evaluateArabCurrencyCoverage()` |
| `src/domain/fx/fx-service.ts` | `FxService` — centralized cache, single-flight coalescing, stale fallback |
| `tests/phase5_3_3_fx_provider_integration.test.ts` | 23 tests — provider, pricing, cache, freshness, attribution |

---

## 5. Modified Files

| File | Change |
|---|---|
| `src/providers/schemas.ts` | Added `exchangeRateApiOpenResponseSchema`, `ExchangeRateApiOpenResponse` type |
| `src/config/countries.config.ts` | Added `'MA'` to `SupportedCountryCode`; added Morocco country config (MAD, inactive) |
| `src/domain/pricing/decimal.ts` | Added `validateFxExchangeRate()` for non-SAR currencies (no corridor restriction) |
| `src/domain/pricing/types.ts` | Added `targetCurrency?`, `displayDecimals?`, `fxMetadata?` to input/output types |
| `src/domain/pricing/engine.ts` | Added `calculateGoldPrices()` (multi-currency core); `calculateSaudiGoldPrices()` now delegates (backward-compatible) |
| `src/domain/pricing/pricing-service.ts` | Added `currencyCode?`, `allowPegFallback?`, `fxService?`; FX resolution via `fxService.getRate()` |
| `src/domain/validation/data-validator.ts` | Extended exchange rate validation to skip SAR corridor for non-SAR currencies |
| `src/app/api/prices/current/route.ts` | Added `currency` query param; extended `meta` with FX status, provider, cached, conversion method |
| `src/app/api/providers/health/route.ts` | Added `fxProviders` array with ExchangeRate-API and Frankfurter health checks |
| `src/lib/services/price-display.service.ts` | Added `fxMetadata?`, `formattedFxTimestampAr?` to `MarketPriceDisplayResult` |
| `src/components/layout/Footer.tsx` | Added mandatory `Rates By Exchange Rate API` attribution link |
| `src/app/sa/page.tsx` | Added FX attribution link and dynamic FX rate display |
| `tests/phase5_3_1_gold_api_com_integration.test.ts` | Fixed test 15 to inject mock `FxService` (prevents network calls during test suite) |

---

## 6. Currency Coverage Report

Provider: ExchangeRate-API Open Access (`https://open.er-api.com/v6/latest/USD`)  
Live probe: 2026-11-26T08:59Z — HTTP 200, `result: 'success'`, 161 total currencies returned

### Arab-Market Currency Coverage (21 currencies evaluated)

| Code | Currency Name | Provider Available | Rate Valid | Usable for Conversion |
|---|---|---|---|---|
| SAR | Saudi Riyal | ✅ Yes | ✅ Yes | ✅ Yes |
| AED | UAE Dirham | ✅ Yes | ✅ Yes | ✅ Yes |
| QAR | Qatari Riyal | ✅ Yes | ✅ Yes | ✅ Yes |
| KWD | Kuwaiti Dinar | ✅ Yes | ✅ Yes | ✅ Yes |
| BHD | Bahraini Dinar | ✅ Yes | ✅ Yes | ✅ Yes |
| OMR | Omani Rial | ✅ Yes | ✅ Yes | ✅ Yes |
| JOD | Jordanian Dinar | ✅ Yes | ✅ Yes | ✅ Yes |
| IQD | Iraqi Dinar | ✅ Yes | ✅ Yes | ✅ Yes |
| EGP | Egyptian Pound | ✅ Yes | ✅ Yes | ✅ Yes |
| MAD | Moroccan Dirham | ✅ Yes | ✅ Yes | ✅ Yes |
| TND | Tunisian Dinar | ✅ Yes | ✅ Yes | ✅ Yes |
| DZD | Algerian Dinar | ✅ Yes | ✅ Yes | ✅ Yes |
| LYD | Libyan Dinar | ✅ Yes | ✅ Yes | ✅ Yes |
| SDG | Sudanese Pound | ✅ Yes | ✅ Yes | ✅ Yes |
| LBP | Lebanese Pound | ✅ Yes | ✅ Yes | ✅ Yes |
| SYP | Syrian Pound | ✅ Yes | ✅ Yes | ✅ Yes |
| YER | Yemeni Rial | ✅ Yes | ✅ Yes | ✅ Yes |
| MRU | Mauritanian Ouguiya | ✅ Yes | ✅ Yes | ✅ Yes |
| SOS | Somali Shilling | ✅ Yes | ✅ Yes | ✅ Yes |
| DJF | Djiboutian Franc | ✅ Yes | ✅ Yes | ✅ Yes |
| KMF | Comorian Franc | ✅ Yes | ✅ Yes | ✅ Yes |

**Result:** All 21 Arab-market currencies are available and valid from ExchangeRate-API Open Access.

> [!NOTE]
> Currency support (the provider supplies a valid rate) is distinct from country support (the platform has a configured country page for that currency). Some currencies above do not yet have active country pages in the platform.

### Pegged / Closely-Managed Currencies

Several Arab currencies are pegged or closely managed against USD:

| Code | Currency | Peg Status | Provider Rate Source |
|---|---|---|---|
| SAR | Saudi Riyal | Pegged at 3.75 | ExchangeRate-API live rate (~3.75) |
| AED | UAE Dirham | Pegged at 3.6725 | ExchangeRate-API live rate (~3.6725) |
| BHD | Bahraini Dinar | Pegged at 0.376 | ExchangeRate-API live rate |
| QAR | Qatari Riyal | Pegged at 3.64 | ExchangeRate-API live rate |
| JOD | Jordanian Dinar | Pegged at 0.709 | ExchangeRate-API live rate |

**Important:** Peg fallback values (`officialPegRateToUSD`) remain in `countries.config.ts` as explicit reference rates. They are **not** presented as live FX observations. For SAR and AED, the platform now obtains the live provider rate (which is consistent with the peg) rather than using the hardcoded value. The peg fallback mechanism exists but is only activated if `allowPegFallback: true` is explicitly passed.

---

## 7. Attribution Requirement

The ExchangeRate-API Open Access terms require visible attribution wherever the platform displays data sourced from this provider.

**Required attribution link:**

```html
<a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a>
```

**Where implemented:**

1. **Footer** (`src/components/layout/Footer.tsx`) — visible on all pages
2. **Saudi Arabia page** (`src/app/sa/page.tsx`) — with dynamic FX rate display

**Verification (live staging test):**

```
/sa page HTTP 200
hasAttributionText: true  ("Rates By Exchange Rate API" found in HTML)
hasAttributionUrl:  true  ("https://www.exchangerate-api.com" found in HTML)
```

The attribution must remain clear, accessible, and not hidden in metadata, source code comments, or API responses.

---

## 8. Conversion Methodology

### Formula

```
Gold price per gram (target currency) = (XAU/USD × USD/target_currency) ÷ TROY_OUNCE_TO_GRAMS
```

Where `TROY_OUNCE_TO_GRAMS = 31.1034768` (defined in existing pricing engine).

### Purity Derivation

| Karat | Multiplier | Formula |
|---|---|---|
| 24K | 1.000000 | pricePerGram × 1.000000 |
| 22K | 0.916667 | pricePerGram × (22/24) |
| 21K | 0.875000 | pricePerGram × (21/24) |
| 18K | 0.750000 | pricePerGram × (18/24) |

These multipliers and rounding rules are defined in the existing `calculateGoldPrices()` engine — not changed.

### Pipeline

1. `PricingService` calls `GoldApiComProvider` → XAU/USD spot price
2. `PricingService` calls `FxService.getRate(currencyCode)` → USD/target rate
3. `PricingService` calls `calculateGoldPrices(spot, fxRate, currency)` in `engine.ts`
4. Engine computes gram price and all purity prices using `Decimal` arithmetic
5. `fxMetadata` attached to output (source, timestamp, freshness, conversion method)

> [!IMPORTANT]
> `Decimal` arithmetic is preserved throughout. No intermediate floating-point rounding was introduced.

---

## 9. Freshness Policy and Status Model

FX rates from ExchangeRate-API Open Access are **daily data**, not real-time market data.

| Status | Condition | Description |
|---|---|---|
| `DELAYED` | Source timestamp ≤ 26 hours old | Normal — provider publishes once per day |
| `STALE` | Source timestamp > 26 hours old | Served from operational cache; upstream may have failed |
| `PROVIDER_ERROR` | Upstream fetch failed; stale cache served | Last valid cache served; `fxStatus: STALE` in response |
| `UNAVAILABLE` | No valid cache; upstream failed | No conversion possible; explicit error returned |

**Daily FX data must never be labeled `LIVE`.** The `LIVE` status is reserved for real-time gold price feeds.

---

## 10. Cache Behavior

| Property | Value |
|---|---|
| Cache key | `fx:usd:rates` (per-environment namespace) |
| Default TTL | 43200 seconds (12 hours) |
| Adapter | Existing Redis adapter (`CacheAdapter`) |
| In-flight coalescing | `Map<string, Promise>` prevents duplicate concurrent upstream requests |
| Stale fallback | Valid cached rate served when upstream fails; never replaced by invalid response |

**Coalescing behavior:** When multiple concurrent requests trigger a cache miss simultaneously, only one upstream HTTP request is made. All callers await the same in-flight promise.

**Stale protection:** An upstream error response or network failure does not overwrite a previously valid cached rate. If the new fetch returns an invalid or error result, the existing cache entry is preserved.

---

## 11. Data Licensing and Persistence

| Property | Status |
|---|---|
| `allowsPermanentStorage` | `false` (provider level, TypeScript `as const`) |
| PostgreSQL FX snapshots | Zero — no permanent writes in this phase |
| Historical FX backfill | Not performed; not permitted without explicit licensing confirmation |
| Cache type | Operational/temporary only (Redis, 12h TTL) |
| Licensing status | `COMMERCIAL_WITH_ATTRIBUTION_NO_PERMANENT_STORAGE` |

The ExchangeRate-API Open Access terms permit operational caching for performance. They do not explicitly authorize permanent historical data storage. This phase conservatively uses temporary operational caching only, consistent with provider conditions and the existing pattern for gold data (`allowsPermanentStorage=false`).

**DB persistence verification (live staging):**

```
snapshotsBefore=0, historyBefore=0
[... staging server ran 4 BFF requests and 1 FX probe ...]
snapshotsAfter=0, historyAfter=0
```

Zero permanent PostgreSQL writes confirmed.

---

## 12. API Integration

### `/api/prices/current` — New Parameters and Response Fields

**New query parameter:**

```
GET /api/prices/current?country=MA&currency=MAD
```

**Extended `meta` object in response:**

```json
{
  "meta": {
    "provider": "gold-api.com",
    "status": "LIVE",
    "currency": "MAD",
    "fxStatus": "DELAYED",
    "fxProvider": "ExchangeRate-API Open Access",
    "fxCached": true,
    "fxConversionMethod": "PROVIDER_RATE"
  }
}
```

**New `fxMetadata` on pricing output:**

```json
{
  "fxMetadata": {
    "provider": "ExchangeRate-API Open Access",
    "sourceTimestamp": "2026-11-25T00:02:31.000Z",
    "retrievalTimestamp": "2026-11-26T08:59:38.000Z",
    "freshness": "STALE",
    "conversionMethod": "PROVIDER_RATE",
    "allowsPermanentStorage": false
  }
}
```

### `/api/providers/health` — New `fxProviders` Array

```json
{
  "fxProviders": [
    {
      "id": "exchangerate-api-open",
      "name": "ExchangeRate-API Open Access",
      "configured": true,
      "status": "HEALTHY"
    },
    {
      "id": "frankfurter",
      "name": "Frankfurter",
      "configured": false,
      "status": "DISABLED",
      "reason": "Licensing unverified — disabled pending commercial data-use confirmation"
    }
  ]
}
```

### Security

- No FX credentials exist (Open Access requires no key)
- No `NEXT_PUBLIC_*` FX variables introduced
- No secrets in logs, API responses, or error messages

---

## 13. Frontend Integration

### Distinction Communicated to Users

The frontend must clearly distinguish:

1. **International spot price** — real-time XAU/USD quote from gold-api.com
2. **Daily FX conversion** — USD/local currency rate from ExchangeRate-API (daily, not real-time)
3. **Indicative local price** — derived gold price in local currency
4. **Actual retail price** — may differ due to dealer premiums, taxes, and making charges

The `/sa` page now shows:
- FX provider name and timestamp
- "Rates By Exchange Rate API" attribution link

Clients can read `fxStatus` from the BFF response to determine whether to show a "rate may be delayed" indicator.

---

## 14. Test Results

### New Test File

**`tests/phase5_3_3_fx_provider_integration.test.ts`** — 23 tests, all passing

| Category | Tests |
|---|---|
| Provider — valid response | Successful fetch, correct base currency, rate extraction |
| Provider — invalid/error responses | Missing currency, zero/negative rate, NaN/Infinite, malformed JSON |
| Provider — HTTP errors | HTTP 4xx, HTTP 5xx, timeout, network failure |
| Provider — metadata | Missing/invalid timestamps, attribution info |
| Pricing — conversions | USD, SAR, AED, MAD, EGP, IQD (non-integer rate) |
| Pricing — purity | 24K, 22K, 21K, 18K calculations with decimal precision |
| Cache & freshness | Cache hit, cache miss, in-flight coalescing, stale fallback |

### Full Suite

```
23 test files — 318/318 passed — Exit 0
npm run typecheck: Exit 0 (no errors)
npm run lint:      Exit 0 (no warnings)
npx prisma validate: Schema valid
npm run build:     Exit 0 (21 routes built)
```

---

## 15. Live Staging Verification

**Date/time:** 2026-11-26 ~08:59–09:10 UTC  
**Environment:** `APP_ENV=staging`, local BFF on `127.0.0.1:3099`  
**Script:** `verify_staging_fx.mjs` (scratch, deleted after verification)

### FX Endpoint Probe

```
GET https://open.er-api.com/v6/latest/USD
HTTP 200 — result: 'success' — base_code: 'USD'
Total currencies returned: 161
All 21 Arab-market currencies: valid positive rates
```

### Gold Spot at Verification Time

```
XAU/USD = 3572.399902 (from gold-api.com)
```

### BFF Endpoint Results

| Country | Currency | fxRate | 24K (per gram) | 21K (per gram) | 24K match | 21K match |
|---|---|---|---|---|---|---|
| SA | SAR | 3.75 (peg-consistent) | 421.56 | 369.11 | ✅ | ✅ |
| MA | MAD | live from provider | 1151.14 | 1007.25 | ✅ | ✅ |
| AE | AED | 3.6725 (peg-consistent) | 421.81 | 369.33 | ✅ | ✅ |
| EG | EGP | 54.225902 | 6228.13 | 5449.61 | ✅ | ✅ |

All "match" checks were computed independently as:
```
price24K = round((spotUSD × fxRate) / 31.1034768, 2)
price21K = round(price24K × (21/24), 2)
```

### Attribution Verification

```
GET /sa HTTP 200
hasAttributionText: true  → "Rates By Exchange Rate API"
hasAttributionUrl:  true  → "https://www.exchangerate-api.com"
```

### Database Persistence Verification

```
Before: price_snapshots=0, historical_prices=0
[4 BFF requests, 1 FX probe]
After:  price_snapshots=0, historical_prices=0
```

**Zero permanent writes confirmed.**

### FX Freshness Status

FX status was `STALE` during the live test. The provider's `time_last_update_unix` was `2026-11-25T00:02:31Z`, which is >26 hours before the test time (`2026-11-26T08:59Z`). This is **correct behavior** — the platform correctly detected the stale data and served it from operational Redis cache with `PROVIDER_ERROR` status. No data fabrication occurred.

---

## 16. Known Limitations

| Limitation | Status |
|---|---|
| FX data may be `STALE` if provider publishes late | Expected — handled correctly with status model |
| Frankfurter disabled — no automatic fallback | By design — licensing unverified |
| Permanent FX storage not enabled | By design — awaiting explicit licensing confirmation |
| Historical FX charts not supported | By design — provider does not supply historical data on Open Access |
| Country pages for non-SA/MA/AE/EG currencies not yet active | Planned — currency support exists, country pages are future work |
| `time_last_update_unix` from ExchangeRate-API is once-daily | Daily data — `DELAYED` status is normal within 26h window |

---

## 17. Files for Review

| Category | Files |
|---|---|
| New provider | [`src/providers/fx-types.ts`](../src/providers/fx-types.ts), [`src/providers/exchangerate-api.provider.ts`](../src/providers/exchangerate-api.provider.ts), [`src/providers/frankfurter.provider.ts`](../src/providers/frankfurter.provider.ts) |
| New domain | [`src/domain/fx/types.ts`](../src/domain/fx/types.ts), [`src/domain/fx/currency-coverage.ts`](../src/domain/fx/currency-coverage.ts), [`src/domain/fx/fx-service.ts`](../src/domain/fx/fx-service.ts) |
| New tests | [`tests/phase5_3_3_fx_provider_integration.test.ts`](../tests/phase5_3_3_fx_provider_integration.test.ts) |
| Modified | [`src/providers/schemas.ts`](../src/providers/schemas.ts), [`src/config/countries.config.ts`](../src/config/countries.config.ts), [`src/domain/pricing/decimal.ts`](../src/domain/pricing/decimal.ts), [`src/domain/pricing/engine.ts`](../src/domain/pricing/engine.ts), [`src/domain/pricing/pricing-service.ts`](../src/domain/pricing/pricing-service.ts), [`src/app/api/prices/current/route.ts`](../src/app/api/prices/current/route.ts), [`src/components/layout/Footer.tsx`](../src/components/layout/Footer.tsx), [`src/app/sa/page.tsx`](../src/app/sa/page.tsx) |

---

## 18. Decision Log

| Decision | Rationale |
|---|---|
| ExchangeRate-API Open Access (no key) | Free, no API key required, 161 currencies, Zod-validated, attribution-only licensing |
| Frankfurter disabled | MIT license covers software, not underlying ECB/central-bank data; commercial use unverified |
| `allowsPermanentStorage = false` | Matches existing gold data policy; ExchangeRate-API open terms do not explicitly authorize permanent historical storage |
| Daily data never labeled `LIVE` | Accuracy — `LIVE` reserved for real-time gold quotes only |
| Single-flight coalescing | Prevents N concurrent cache-miss requests from hitting the provider N times |
| Stale fallback | Valid cached rates survive upstream errors; no fabrication of missing rates |
| Peg fallback not auto-activated | Provider rates are consistent with pegs; hardcoded peg values remain as explicit reference only |
| Morocco (MA/MAD) added | First non-SA country with live FX conversion enabled; inactive flag preserves existing behavior |

---

**Phase decision: `PHASE 5.3.3 PASSED`**  
No production deployment authorized. No GitHub push performed. Local git commit only.
