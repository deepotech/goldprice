# Phase 5 — Controlled Live Price Ingestion Architecture

**Date:** 2026-11-23  
**Status:** IMPLEMENTED AND VERIFIED VIA TEST SUITE  
**Service:** `LivePriceIngestionService` (`src/domain/ingestion/live-price-ingestion.service.ts`)

---

## 1. The 11-Step Ingestion Pipeline

The live data ingestion process enforces a strict sequential pipeline before any observation is persisted or cached:

```
[ Step 1: Request Provider Observations ] (Primary: GoldAPI.io, Secondary: Metals-API)
                    │
                    ▼
[ Step 2: Validate Response Structure ] (Zod Schema Validation)
                    │
                    ▼
[ Step 3: Validate Source Timestamps ] (Epoch verification, skew <= 120s, staleness <= 1800s)
                    │
                    ▼
[ Step 4: Validate Price Units ] (USD per Troy Ounce)
                    │
                    ▼
[ Step 5: Validate Currency & Exchange Rate ] (USD base, 3.75 SAR/USD corridor)
                    │
                    ▼
[ Step 6: Run Data Quality Checks ] (Finite Decimal, positive bounds [$500 - $10,000])
                    │
                    ▼
[ Step 7: Detect Anomalies & Discrepancies ] (Single-tick volatility + Cross-provider spread)
                    │
                    ▼
[ Step 8: Calculate Karat Breakdown & Provenance ] (24K, 22K, 21K, 18K, 14K tagged with source)
                    │
                    ▼
[ Step 9: Persist Accepted Observations ] (PriceSnapshot, HistoricalPrice, IngestionBatch, ProviderHealth)
                    │
                    ▼
[ Step 10: Update Cache ONLY After Acceptance ] (Environment-isolated cache key with 60s TTL)
                    │
                    ▼
[ Step 11: Update System Status Accurately ] (LIVE, DELAYED, STALE, MARKET_CLOSED, PROVIDER_ERROR)
```

---

## 2. Separation of Temporal Concepts

A critical failure in amateur pricing engines is confusing arrival time with market observation time. The platform explicitly separates and stores four distinct temporal metrics:

1. **Provider Observation Time (`sourceTimestamp`):**  
   The actual timestamp reported by the exchange/LBMA when the gold trade was executed.
2. **Ingestion Time (`retrievalTimestamp`):**  
   The server timestamp when our platform received and processed the HTTP response.
3. **Last Successful Update (`lastSuccessfulUpdate`):**  
   The timestamp of the last complete ingestion cycle that succeeded without error.
4. **Last Valid Market Observation (`lastValidMarketObservation`):**  
   The timestamp of the latest accepted, uncorrupted market tick.

> [!IMPORTANT]
> **Freshness Invariant:**  
> A newly ingested tick that contains an old timestamp (e.g., from an upstream provider cache) is **NEVER** treated as fresh `LIVE` market data. Freshness is calculated exclusively against `sourceTimestamp`, never `retrievalTimestamp`.

---

## 3. Multi-Provider Fallback & Cross-Validation Policy

```mermaid
flowchart TD
    Start[Trigger Ingestion Cycle - 60s Interval] --> CheckPrimary{GoldAPI.io Configured?}
    CheckPrimary -- Yes --> FetchPrimary[Call GoldAPI.io /api/XAU/USD]
    CheckPrimary -- No --> CheckSecondary{Metals-API Configured?}

    FetchPrimary -- Success 200 --> ValPrimary{Valid & Fresh?}
    FetchPrimary -- Fail / 5xx / 429 --> CheckSecondary

    CheckSecondary -- Yes --> FetchSecondary[Call Metals-API /api/latest]
    CheckSecondary -- No --> StaleCache{Stale Cache Available?}

    ValPrimary -- Yes --> CrossVal{Secondary Also Active?}
    ValPrimary -- No --> CheckSecondary

    CrossVal -- Yes --> CheckSpread{Spread > 1.5%?}
    CrossVal -- No --> AcceptPrimary[Accept Primary Tick]

    CheckSpread -- No --> AcceptPrimary
    CheckSpread -- Yes --> LogAnomaly[Record AnomalyEvent in DB]
    LogAnomaly --> AcceptPrimary

    FetchSecondary -- Success --> ValSecondary{Valid & Fresh?}
    FetchSecondary -- Fail --> StaleCache

    ValSecondary -- Yes --> AcceptSecondary[Accept Secondary as Fallback]
    ValSecondary -- No --> StaleCache

    StaleCache -- Yes --> ServeStale[Serve Stale Cache with PROVIDER_ERROR]
    StaleCache -- No --> FailClosed[Fail Closed: 503 UNAVAILABLE]
```

### Ingestion Rules:
- Primary and secondary prices are **never averaged**.
- If both providers respond, cross-provider discrepancy is measured:
  - Discrepancy `< 0.5%`: `CONCORDANT` (Normal)
  - Discrepancy `0.5% - 1.5%`: `MINOR_VARIANCE` (Acceptable)
  - Discrepancy `1.5% - 3.5%`: `ELEVATED_SPREAD` (Warning logged)
  - Discrepancy `> 3.5%`: `MATERIAL_DISAGREEMENT` (Critical anomaly flagged)
- In the event of primary failure, the system falls back to the secondary provider cleanly with explicit provenance tracking (`sourceProvider: 'Metals-API'`).

---

## 4. Quota and Polling Schedule

- **Recommended Cadence:** 60 seconds during open market hours.
- **LBMA / COMEX Market Closure:** Friday 21:00 London to Sunday 22:00 London. During weekend closure, polling cadence is reduced to 15–30 minutes to conserve API quota.
- **Daily Request Volume:** At 60-second intervals during open market days, the platform generates 1,440 requests/day, remaining well within GoldAPI Pro fair use and Metals-API Pro 5,000/day quotas.
