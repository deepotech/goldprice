# PHASE 3 BASELINE AUDIT

**Date:** 2026-11-22  
**Auditor:** Antigravity  
**Branch:** `master`  
**Latest Baseline Commit:** `60a2bd8` (Phase 2 audit: 5 concerns verified, 109 tests pass, all checks clean)  
**Historical Commits Verified in Git Tree:**
- Phase 1 Baseline: `36998825c68b58fe883af6020730f759d04d10e6`
- Phase 2 Implementation: `70412361b7ed12d9a106256470c8066b295e47ca`
- Phase 2 Audit Verification: `60a2bd8`

---

## 1. Actual Repository State

- **Working Directory:** `c:\Users\HP\Desktop\Gold Price Platform`
- **Git Status:** Working tree clean, zero uncommitted changes.
- **Node.js Environment:** Windows, Next.js 15.1.7, React 19.0.0, TypeScript 5.7.3, Vitest 3.0.6.
- **Package Manager:** `npm` with standard `package-lock.json`.
- **Baseline Test Suite:** 109 tests across 12 test files — 100% passing.
- **TypeScript Typecheck:** Clean (zero errors with `tsc --noEmit`).
- **ESLint:** Clean (zero warnings or errors).
- **Next.js Production Build:** Successful (11 routes compiled, 4 dynamic API endpoints).

---

## 2. Existing Architecture & Interfaces

The codebase currently contains the following core domains and modules:

1. **Pricing Engine (`src/domain/pricing/`):**
   - `decimal.ts`: Financial arithmetic with half-up rounding using exponent-string manipulation (`roundHalfUp`), avoiding IEEE 754 precision traps.
   - `engine.ts`: Core pure functions `calculateSaudiGoldPrices` and `calculateCaratFrom24K` producing exact prices per gram and per ounce with source metadata and freshness status.
   - `types.ts`: Domain models (`PricingEngineInput`, `PricingEngineOutput`, `CaratCalculationOutput`, `DataFreshnessStatus`).
   - `pricing-service.ts`: Orchestrator coordinating Cache -> Primary Provider -> Backup Provider -> Validation -> Anomaly Detection -> Engine -> History Repository.
   - `fixtures.ts`: Local development fixture labeled strictly with `isSimulated: true`.

2. **Providers Layer (`src/providers/`):**
   - `types.ts`: Provider contract `IGoldPriceProvider` requiring `fetchSpotPriceUSD` and `checkHealth()`.
   - `gold-api.provider.ts`: GoldAPI.io adapter with timeout, Zod validation, error classification, zero key logging.
   - `metals-api.provider.ts`: Metals-API adapter supporting multi-base exchange rates and error payloads.
   - `schemas.ts`: Zod schemas verifying real API response formats.

3. **Validation & Quality (`src/domain/validation/`):**
   - `data-validator.ts`: Multi-check validation layer checking spot bounds, currency, staleness, NaN, provider discrepancy.

4. **Anomaly Detection (`src/domain/anomaly/`):**
   - `anomaly-detector.ts`: Multi-stage verification engine with 4-tier decision tree, audit logging, and preservation of raw candidate prices.

5. **Data Freshness & Market Status (`src/domain/status/`):**
   - `data-status-manager.ts`: State machine deriving 7 states (`LIVE`, `DELAYED`, `STALE`, `MARKET_CLOSED`, `PROVIDER_ERROR`, `SIMULATED`, `UNAVAILABLE`).
   - `isGlobalGoldMarketClosed`: Weekend schedule check (Fri 21:00 UTC to Sun 22:00 UTC).

6. **History & Persistence (`src/domain/history/`):**
   - `types.ts`: `PriceHistoryRecord`, `HistoryQueryOptions`, `IPriceHistoryRepository`.
   - `price-history-repository.ts`: `InMemoryPriceHistoryRepository` with dual in-memory partitions (`productionRecords` and `simulatedRecords`).

7. **Caching Layer (`src/lib/cache/`):**
   - `types.ts`: `ICacheAdapter`, `ISharedCacheAdapter`.
   - `in-memory-cache.ts`: `InMemoryCacheAdapter` with single-flight request coalescing via `inFlightRequests` Map.

8. **Tax Domain (`src/domain/tax/`):**
   - `vat-calculator.ts`: Decoupled VAT engine evaluating ZATCA rules (0% on investment gold >= 99% purity with certificate; 15% on retail jewellery).

---

## 3. Current Database-Related Dependencies

- **Current State:** Zero database drivers or ORMs currently installed.
- **Dependencies in `package.json`:**
  - `next`: 15.1.7
  - `react`: 19.0.0
  - `react-dom`: 19.0.0
  - `zod`: 3.24.2
  - `lucide-react`: 1.16.0
- **Database Needed for Phase 3:** Prisma ORM (`@prisma/client` and `prisma` CLI) configured for PostgreSQL.

---

## 4. Existing Cache Limitations

1. **Process Isolation Only:** `InMemoryCacheAdapter` resides entirely within a single Node.js runtime heap. In serverless or containerized multi-instance environments (e.g. Vercel, AWS ECS, Kubernetes), instances do not share cache state, leading to redundant provider API calls and cache inconsistency.
2. **Key Namespace:** Cache keys are currently formatted as `gold:prices:sa` without an explicit environment prefix (`production:`, `development:`, `simulated:`).
3. **No Distributed Lock:** Single-flight request coalescing works only within a single Node.js event loop via a local `Map<string, Promise<any>>`.

---

## 5. Existing History Persistence Limitations

1. **Volatile Memory:** `InMemoryPriceHistoryRepository` loses all price ticks whenever the server restarts or a serverless function re-spawns.
2. **No Persistent Auditing:** Anomaly detection events are stored in an in-memory array (`AnomalyDetector.auditLog`) that is cleared on process termination.
3. **Provider Health:** Provider health statuses are checked transiently and not persisted across restarts.
4. **Query Boundaries:** In-memory filtering uses basic Javascript array methods without database-level indexing, pagination, or query optimization.

---

## 6. Compatibility & Architecture Risks

1. **Prisma with React 19 / Next.js 15:** Must ensure Prisma Client singleton pattern prevents duplicate connections during Next.js Hot Module Replacement (HMR) in development.
2. **Server-Side Boundary:** Prisma Client must remain strictly server-side (`server-only` or restricted to server files) and never leak to client bundles.
3. **Financial Precision:** PostgreSQL columns for financial amounts (`spotPrice`, `pricePerGram`, exchange rates) must use `Decimal(p, s)` (e.g., `Decimal(12, 4)` and `Decimal(14, 6)`), never `Double` or `Float`.
4. **DST / London Market Hours Limitation:** As documented in `PHASE_2_AUDIT_REPORT.md`, `isGlobalGoldMarketClosed` used fixed UTC 21:00 Friday / 22:00 Sunday, which does not account for British Summer Time (BST = UTC+1). This needs resolution via `Europe/London` timezone awareness.
5. **No Live Database in Local Environment:** If no live PostgreSQL server is running locally, the project must provide verified schema, migrations, and a database adapter that can fall back gracefully or run against integration test mocks without failing the baseline build or tests.

---

## 7. Baseline Verification Test Results

```
Test Files  12 passed (12)
     Tests  109 passed (109)
  Duration  2.50s
```
- `npm run typecheck`: Exit code 0 (clean).
- `npm run lint`: Exit code 0 (clean).
- `npm run build`: Exit code 0 (clean).

---

## 8. Specification vs. Code Discrepancies & Resolutions

1. **Database Schema Design:** Phase 0.5 created an initial `DATABASE_SCHEMA.md` with early concepts. Phase 3 introduces the final normalized models: `PriceSnapshot`, `HistoricalPrice`, `ProviderHealth`, `AnomalyEvent`, and `IngestionBatch`, adhering strictly to Decimal types, environment tags, and dual-timestamp tracking.
2. **Market Hours:** LBMA schedule will be upgraded from fixed UTC to timezone-aware `Europe/London` using Node.js `Intl.DateTimeFormat`.
3. **Environment Isolation:** All persistence interfaces will explicitly require `environment: 'PRODUCTION' | 'DEVELOPMENT' | 'SIMULATED'`, failing closed if missing.

The repository baseline is fully confirmed and verified. We can proceed safely with Task 1.
