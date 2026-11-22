# Database Schema Specification — Gold Price Platform (Phase 3)

**Schema File:** `prisma/schema.prisma`  
**Migration Path:** `prisma/migrations/20261122000000_init_persistent_infrastructure/migration.sql`  
**Engine:** PostgreSQL 16+

---

## 1. Table Definitions

### A. `price_snapshots`
Stores aggregated validated price snapshots calculated for each market.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT` | `PRIMARY KEY` | UUID v4 |
| `market` | `VARCHAR(10)` | `NOT NULL` | Country/market code (`SA`, `AE`, `KW`, `EG`) |
| `currency` | `VARCHAR(10)` | `NOT NULL` | Local fiat currency (`SAR`, `AED`, `KWD`, `EGP`) |
| `spotPriceUSD` | `DECIMAL(12, 4)` | `NOT NULL` | Spot price in USD per troy ounce |
| `usdToCurrencyRate` | `DECIMAL(14, 6)` | `NOT NULL` | Exchange rate from USD to local currency |
| `price24K` | `DECIMAL(12, 4)` | `NOT NULL` | Calculated pure gold price per gram |
| `price22K` | `DECIMAL(12, 4)` | `NOT NULL` | 22K gold price per gram |
| `price21K` | `DECIMAL(12, 4)` | `NOT NULL` | 21K gold price per gram |
| `price18K` | `DECIMAL(12, 4)` | `NOT NULL` | 18K gold price per gram |
| `price14K` | `DECIMAL(12, 4)` | `NOT NULL` | 14K gold price per gram |
| `priceOunceLocal` | `DECIMAL(14, 4)` | `NOT NULL` | Troy ounce spot in local currency |
| `sourceProvider` | `VARCHAR(50)` | `NOT NULL` | Feed source (`GoldAPI.io`, `Metals-API`) |
| `sourceTimestamp` | `TIMESTAMP(3)` | `NOT NULL` | Original feed timestamp from provider |
| `retrievedAt` | `TIMESTAMP(3)` | `NOT NULL` | Timestamp when server retrieved the response |
| `validatedAt` | `TIMESTAMP(3)` | `NOT NULL` | Timestamp when validation passed |
| `dataStatus` | `VARCHAR(30)` | `NOT NULL` | `LIVE`, `DELAYED`, `STALE`, `MARKET_CLOSED`, `SIMULATED` |
| `environment` | `VARCHAR(20)` | `NOT NULL` | `PRODUCTION`, `DEVELOPMENT`, `SIMULATED` |
| `isSimulated` | `BOOLEAN` | `DEFAULT false` | Strict isolation flag |
| `validationMetadata` | `JSONB` | `NULLABLE` | Validator diagnostics |
| `createdAt` | `TIMESTAMP(3)` | `DEFAULT now()` | Ingestion timestamp |

**Indexes:**
- `INDEX [market, environment, sourceTimestamp DESC]`
- `INDEX [environment, isSimulated, sourceTimestamp DESC]`

---

### B. `historical_prices`
Granular historical records for each carat and country observation.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT` | `PRIMARY KEY` | UUID v4 |
| `market` | `VARCHAR(10)` | `NOT NULL` | Market code (`SA`) |
| `carat` | `INTEGER` | `NOT NULL` | Carat purity (`24`, `22`, `21`, `18`, `14`) |
| `pricePerGram` | `DECIMAL(12, 4)` | `NOT NULL` | Display price per gram |
| `currency` | `VARCHAR(10)` | `NOT NULL` | Currency code (`SAR`) |
| `spotPriceUSD` | `DECIMAL(12, 4)` | `NOT NULL` | Underlying spot USD/oz |
| `exchangeRateToUSD` | `DECIMAL(14, 6)` | `NOT NULL` | Peg exchange rate |
| `sourceProvider` | `VARCHAR(50)` | `NOT NULL` | Feed identifier |
| `sourceTimestamp` | `TIMESTAMP(3)` | `NOT NULL` | Source tick timestamp |
| `retrievedAt` | `TIMESTAMP(3)` | `NOT NULL` | Retrieval timestamp |
| `validationStatus` | `VARCHAR(30)` | `NOT NULL` | `VALIDATED`, `ANOMALY_FLAGGED`, `REJECTED` |
| `environment` | `VARCHAR(20)` | `NOT NULL` | Isolation environment |
| `isSimulated` | `BOOLEAN` | `DEFAULT false` | Simulation flag |
| `metadata` | `JSONB` | `NULLABLE` | Audit metadata |
| `createdAt` | `TIMESTAMP(3)` | `DEFAULT now()` | Ingestion timestamp |

**Unique Constraint (Deduplication):**
- `UNIQUE [market, carat, sourceProvider, sourceTimestamp, environment, isSimulated]`  
  *Prevents duplicate historical ingestion when the exact same observation is fetched or re-processed repeatedly.*

**Indexes:**
- `INDEX [market, carat, environment, sourceTimestamp DESC]`
- `INDEX [environment, isSimulated, sourceTimestamp DESC]`
- `INDEX [sourceTimestamp DESC]`

---

### C. `provider_health`
Stores diagnostic health observations for upstream providers. Never stores credentials.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT` | `PRIMARY KEY` | UUID v4 |
| `provider` | `VARCHAR(50)` | `NOT NULL` | Provider name |
| `status` | `VARCHAR(30)` | `NOT NULL` | `READY`, `NOT_CONFIGURED`, `OUTAGE`, `DEGRADED` |
| `isConfigured` | `BOOLEAN` | `DEFAULT false` | Has credentials in environment |
| `isAvailable` | `BOOLEAN` | `DEFAULT false` | Last request succeeded |
| `lastSuccessfulRequestAt` | `TIMESTAMP(3)` | `NULLABLE` | Timestamp of last successful fetch |
| `lastFailedRequestAt` | `TIMESTAMP(3)` | `NULLABLE` | Timestamp of last failed fetch |
| `consecutiveFailures` | `INTEGER` | `DEFAULT 0` | Current consecutive error count |
| `lastErrorCode` | `VARCHAR(50)` | `NULLABLE` | Typed error classification |
| `lastLatencyMs` | `INTEGER` | `NULLABLE` | Response round-trip time in milliseconds |
| `environment` | `VARCHAR(20)` | `NOT NULL` | Isolation environment |
| `checkedAt` | `TIMESTAMP(3)` | `DEFAULT now()` | Timestamp of health check |
| `createdAt` | `TIMESTAMP(3)` | `DEFAULT now()` | Record creation timestamp |
| `updatedAt` | `TIMESTAMP(3)` | `NOT NULL` | Record modification timestamp |

**Unique Constraint:**
- `UNIQUE [provider, environment]`

---

### D. `anomaly_events`
Persists anomaly detection evaluations without mutating or replacing original candidate values.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT` | `PRIMARY KEY` | UUID v4 |
| `provider` | `VARCHAR(50)` | `NOT NULL` | Provider name |
| `eventType` | `VARCHAR(40)` | `NOT NULL` | Detection status enum |
| `severity` | `VARCHAR(20)` | `NOT NULL` | `INFO`, `WARNING`, `CRITICAL` |
| `action` | `VARCHAR(30)` | `NOT NULL` | `ACCEPT`, `ACCEPT_VERIFIED`, `FLAG_FOR_VERIFICATION`, `REJECT_SUSPICIOUS` |
| `originalPriceUSD` | `DECIMAL(12, 4)` | `NOT NULL` | Candidate spot price (unmutated) |
| `referencePriceUSD` | `DECIMAL(12, 4)` | `NULLABLE` | Baseline prior spot price |
| `secondaryPriceUSD` | `DECIMAL(12, 4)` | `NULLABLE` | Secondary independent provider price |
| `changePercent` | `DECIMAL(8, 4)` | `NOT NULL` | Calculated jump percentage |
| `secondaryDiffPercent` | `DECIMAL(8, 4)` | `NULLABLE` | Discrepancy with secondary |
| `sourceTimestamp` | `TIMESTAMP(3)` | `NOT NULL` | Source observation timestamp |
| `detectedAt` | `TIMESTAMP(3)` | `DEFAULT now()` | Evaluation timestamp |
| `verificationStatus` | `VARCHAR(40)` | `NOT NULL` | Outcome classification |
| `reasonAr` | `TEXT` | `NOT NULL` | Human-readable explanation in Arabic |
| `environment` | `VARCHAR(20)` | `NOT NULL` | Isolation environment |
| `isSimulated` | `BOOLEAN` | `DEFAULT false` | Simulation flag |
| `metadata` | `JSONB` | `NULLABLE` | Raw provider response payload |
| `createdAt` | `TIMESTAMP(3)` | `DEFAULT now()` | Record creation timestamp |

**Indexes:**
- `INDEX [provider, environment, detectedAt DESC]`
- `INDEX [verificationStatus, environment]`
- `INDEX [severity, detectedAt DESC]`

---

### E. `ingestion_batches`
Tracks batch ingestion attempts, duplicate skip counts, and operational audit outcomes.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `TEXT` | `PRIMARY KEY` | UUID v4 |
| `batchId` | `VARCHAR(100)` | `UNIQUE` | Unique ingestion run identifier |
| `provider` | `VARCHAR(50)` | `NOT NULL` | Feed source |
| `market` | `VARCHAR(10)` | `NOT NULL` | Market code |
| `sourceTimestamp` | `TIMESTAMP(3)` | `NULLABLE` | Source timestamp |
| `retrievedAt` | `TIMESTAMP(3)` | `NOT NULL` | Retrieval timestamp |
| `environment` | `VARCHAR(20)` | `NOT NULL` | Isolation environment |
| `isSimulated` | `BOOLEAN` | `DEFAULT false` | Simulation flag |
| `status` | `VARCHAR(30)` | `NOT NULL` | `SUCCESS`, `VALIDATION_FAILED`, `ANOMALY_REJECTED`, `DUPLICATE_SKIPPED` |
| `recordCount` | `INTEGER` | `DEFAULT 0` | Ingested records count |
| `errorMessage` | `TEXT` | `NULLABLE` | Failure description if failed |
| `createdAt` | `TIMESTAMP(3)` | `DEFAULT now()` | Batch timestamp |
