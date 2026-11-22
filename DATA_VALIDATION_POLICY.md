# Data Validation Policy
**Phase:** 2  
**Last Updated:** 2026-11-22  
**Location:** `src/domain/validation/data-validator.ts`

---

## 1. Policy Summary

Every provider response passes through a strict validation pipeline **before** it reaches the pricing engine. Invalid data is rejected with a typed error code. The last known valid price is retained for emergency fallback.

## 2. Validation Checks (in order)

| Check | Rule | Reject Code |
|---|---|---|
| Numeric type | Must be a finite JavaScript number | `INVALID_PRICE_NON_FINITE` |
| Positive floor | Spot price ≥ $500 | `PRICE_BELOW_MINIMUM` |
| Plausibility ceiling | Spot price ≤ $10,000 | `PRICE_ABOVE_MAXIMUM` |
| Currency | Must be `'USD'` | `INVALID_CURRENCY` |
| Exchange rate corridor | USD/SAR rate must be in [3.50, 4.00] | `INVALID_EXCHANGE_RATE` |
| Source timestamp parseable | Must parse as valid ISO 8601 date | `INVALID_TIMESTAMP` |
| Future clock skew | Timestamp must not be > 60s in the future | `FUTURE_TIMESTAMP` |
| Staleness | Timestamp age must be ≤ 1800s (30 min) | `STALE_DATA` |
| Duplicate detection | Same price + same timestamp as last tick | `DUPLICATE_OBSERVATION` |

## 3. Provider Disagreement Policy

Provider discrepancy is measured as `|P1 - P2| / P1 × 100%`.

| Discrepancy Band | Classification | Acceptable |
|---|---|---|
| < 0.5% | `CONCORDANT` | ✅ |
| 0.5% – 1.5% | `MINOR_VARIANCE` | ✅ |
| 1.5% – 3.5% | `ELEVATED_SPREAD` | ✅ |
| > 3.5% | `MATERIAL_DISAGREEMENT` | ❌ — requires verification |

**When providers materially disagree:** both values and the discrepancy percentage are logged. The price is **not** silently accepted from either provider.

## 4. Stale Fallback Retention

When a live tick is unavailable or rejected, the last known valid price stored in the cache is served with `dataFreshnessStatus: 'STALE'` or `'PROVIDER_ERROR'` — **never** silently re-labeled as `'LIVE'`.

## 5. Assumptions Documented

- USD/SAR peg corridor [3.50, 4.00] is based on the SAMA official peg of 3.75 ± reasonable bounds. This is not a floating-rate assumption.
- Spot price sanity bounds ($500–$10,000) are informed by historical LBMA ranges. They should be reviewed and updated if gold markets undergo structural regime changes.
