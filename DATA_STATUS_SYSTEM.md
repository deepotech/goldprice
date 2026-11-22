# Data Status System
**Phase:** 2  
**Last Updated:** 2026-11-22  
**Location:** `src/domain/status/data-status-manager.ts`

---

## 1. Status Definitions

| Status | Meaning | Display Guidance |
|---|---|---|
| `LIVE` | Fresh feed ≤ 120 seconds old while market is open | Green indicator — real-time |
| `DELAYED` | Feed 2–30 minutes old | Yellow indicator — mention delay |
| `STALE` | Feed > 30 minutes old (emergency fallback retained) | Orange indicator — warn user |
| `MARKET_CLOSED` | Weekend / holiday market hours | Neutral — show Friday close |
| `PROVIDER_ERROR` | Live feed failed, serving cached price | Orange — mention technical issue |
| `SIMULATED` | Development fixture data | Amber banner — explicit warning to developer/tester |
| `UNAVAILABLE` | No data at all — no cache, no provider | Red — service degraded |

## 2. Derivation Rules (State Machine)

A price is **never** labeled `LIVE` merely because it was calculated recently. `LIVE` requires all of:
1. `isSimulated === false`
2. `hasValidData === true`
3. Global gold market is currently open (not weekend/holiday)
4. `sourceTimestamp` age ≤ 120 seconds

```
isSimulated? → SIMULATED
hasValidData? No → UNAVAILABLE
hasProviderError + isFallback? → PROVIDER_ERROR
isGlobalMarketClosed()? → MARKET_CLOSED
sourceAge <= 120s? → LIVE
sourceAge <= 1800s? → DELAYED
sourceAge > 1800s? → STALE
```

## 3. Weekend Market Close Schedule

Based on LBMA / COMEX trading hours (UTC):

| Period | Status |
|---|---|
| Friday 21:00 UTC → Sunday 22:00 UTC | `MARKET_CLOSED` |
| Monday 00:00 UTC → Friday 21:00 UTC (approx) | Open windows |

The `isGlobalGoldMarketClosed(date)` function implements this check and is fully testable with injected dates.

## 4. Important Rule

> [!IMPORTANT]
> The UI layer must display the `dataFreshnessStatus` prominently whenever the value is not `LIVE`. Showing a `STALE` or `PROVIDER_ERROR` price without an explicit user-visible indicator violates data integrity requirements.
