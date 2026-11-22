# Gold Pricing Engine Architecture
**Phase:** 2  
**Last Updated:** 2026-11-22  
**Status:** Implemented & Tested

---

## 1. Standalone Engine Design Principles

The pricing engine (`src/domain/pricing/engine.ts`) is **completely independent of UI, framework, and provider concerns**. It accepts a typed `PricingEngineInput` and produces a typed `PricingEngineOutput` with zero side effects.

## 2. Formula

```
Price24K per gram (SAR) = (SpotPriceUSD × USDToSAR) / 31.1034768

PriceCarat per gram = Price24K × (Carat / 24)
```

**Constant:** `1 troy ounce = 31.1034768 grams` (LBMA standard)

## 3. Arithmetic Strategy

| Property | Setting |
|---|---|
| Intermediate precision | 8 decimal places |
| Display precision | 2 decimal places |
| Rounding mode | Half-Up (round away from zero at x.5) |
| IEEE 754 bias mitigation | Exponent-string rounding (`Number(Math.round(Number(v+'e'+d))+'e-'+d)`) |
| NaN / Infinity inputs | Throws `PricingValidationError` immediately |

## 4. Input Contract (`PricingEngineInput`)

| Field | Type | Description |
|---|---|---|
| `spotPriceUSD` | number | XAU/USD spot price (bounds: $500–$10,000) |
| `spotPriceCurrency` | `'USD'` | Only USD accepted by the engine |
| `usdToSarRate` | number | USD/SAR rate (corridor: 3.50–4.00) |
| `sourceProvider` | string | Non-empty provider identifier |
| `sourceTimestamp` | ISO 8601 | When the market tick occurred |
| `retrievalTimestamp` | ISO 8601 | When our server retrieved it |
| `dataStatus` | DataFreshnessStatus | Explicit status (not auto-derived) |
| `isSimulated` | boolean | Must be true for all test/mock data |

## 5. Output Contract (`PricingEngineOutput`)

Provides: troy ounce in SAR, 24K / 22K / 21K / 18K / 14K per gram (raw + display + formatted string), calculation timestamp, freshness status, full source metadata.

## 6. Invalid Input Behavior

All invalid inputs throw `PricingValidationError` (a typed Error subclass) with:
- `code`: machine-readable error code (e.g. `VALUE_BELOW_MINIMUM`)
- `field`: which input field failed
- `value`: the rejected value (never credentials)
