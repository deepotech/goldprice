# PostgreSQL Migration & Schema Audit — Phase 3.1

**Audit Target:** `prisma/schema.prisma` & `prisma/migrations/20261122000000_init_persistent_infrastructure/migration.sql`  
**Target Engine:** PostgreSQL 16+  
**Audit Status:** Static DDL & Schema Audit Complete; Real Migration Execution **UNVERIFIED**  

---

## 1. Schema Structure & Database Types

The Prisma schema defines five persistent entities. All numeric financial values use explicit SQL `DECIMAL` types to eliminate IEEE 754 floating-point inaccuracies.

### Model 1: `price_snapshots` (Table: `price_snapshots`)
Stores validated, aggregated price snapshots across international gold markets.

| Column | PostgreSQL Type | Nullable | Default | Purpose / Justification |
|---|---|---|---|---|
| `id` | `TEXT` | No | UUID v4 | Primary key |
| `market` | `VARCHAR(10)` | No | - | Country/market ISO code (`SA`, `AE`, `KW`, `EG`) |
| `currency` | `VARCHAR(10)` | No | - | ISO-4217 currency code (`SAR`, `AED`, `KWD`, `EGP`) |
| `spotPriceUSD` | `DECIMAL(12, 4)` | No | - | Spot price in USD per troy ounce (up to $99,999,999.9999) |
| `usdToCurrencyRate` | `DECIMAL(14, 6)` | No | - | Exchange rate to USD with 6 decimal places |
| `price24K` | `DECIMAL(12, 4)` | No | - | Pure gold per gram in local currency |
| `price22K` | `DECIMAL(12, 4)` | No | - | 22 Karat price per gram |
| `price21K` | `DECIMAL(12, 4)` | No | - | 21 Karat price per gram (benchmark retail) |
| `price18K` | `DECIMAL(12, 4)` | No | - | 18 Karat price per gram |
| `price14K` | `DECIMAL(12, 4)` | No | - | 14 Karat price per gram |
| `priceOunceLocal` | `DECIMAL(14, 4)` | No | - | Spot per ounce in local currency |
| `sourceProvider` | `VARCHAR(50)` | No | - | Originating provider name |
| `sourceTimestamp` | `TIMESTAMP(3)` | No | - | Timestamp reported by upstream feed |
| `retrievedAt` | `TIMESTAMP(3)` | No | - | Timestamp feed payload was ingested |
| `validatedAt` | `TIMESTAMP(3)` | No | - | Timestamp mathematical validation passed |
| `dataStatus` | `VARCHAR(30)` | No | - | Freshness state (`LIVE`, `DELAYED`, `STALE`, etc.) |
| `environment` | `VARCHAR(20)` | No | - | Environment tag (`PRODUCTION`, `DEVELOPMENT`, `SIMULATED`) |
| `isSimulated` | `BOOLEAN` | No | `false` | Explicit binary simulation discriminator |
| `validationMetadata` | `JSONB` | Yes | `NULL` | Forensic diagnostics and raw provider ticks |
| `createdAt` | `TIMESTAMP(3)` | No | `CURRENT_TIMESTAMP` | Row insertion timestamp |

---

### Model 2: `historical_prices` (Table: `historical_prices`)
Stores fine-grained time-series price points for individual carats.

| Column | PostgreSQL Type | Nullable | Default | Purpose / Justification |
|---|---|---|---|---|
| `id` | `TEXT` | No | UUID v4 | Primary key |
| `market` | `VARCHAR(10)` | No | - | Market code |
| `carat` | `INTEGER` | No | - | Carat integer (`24`, `22`, `21`, `18`, `14`) |
| `pricePerGram` | `DECIMAL(12, 4)` | No | - | Gram price with sub-cent precision |
| `currency` | `VARCHAR(10)` | No | - | Local currency code |
| `spotPriceUSD` | `DECIMAL(12, 4)` | No | - | Underlying raw spot price |
| `exchangeRateToUSD` | `DECIMAL(14, 6)` | No | - | Applied exchange rate |
| `sourceProvider` | `VARCHAR(50)` | No | - | Feed source name |
| `sourceTimestamp` | `TIMESTAMP(3)` | No | - | Tick timestamp |
| `retrievedAt` | `TIMESTAMP(3)` | No | - | Ingestion timestamp |
| `validationStatus` | `VARCHAR(30)` | No | - | Status (`VALIDATED`, `ANOMALY_FLAGGED`, `REJECTED`) |
| `environment` | `VARCHAR(20)` | No | - | Environment partition |
| `isSimulated` | `BOOLEAN` | No | `false` | Simulation flag |
| `metadata` | `JSONB` | Yes | `NULL` | Supplementary attributes |
| `createdAt` | `TIMESTAMP(3)` | No | `CURRENT_TIMESTAMP` | Row creation time |

---

### Model 3: `provider_health` (Table: `provider_health`)
Tracks operational health, availability, and response latencies without credentials.

| Column | PostgreSQL Type | Nullable | Default | Purpose / Justification |
|---|---|---|---|---|
| `id` | `TEXT` | No | UUID v4 | Primary key |
| `provider` | `VARCHAR(50)` | No | - | Provider identifier (`GoldAPI.io`, `Metals-API`) |
| `status` | `VARCHAR(30)` | No | - | Health status (`READY`, `NOT_CONFIGURED`, `OUTAGE`) |
| `isConfigured` | `BOOLEAN` | No | `false` | Presence of credentials in server environment |
| `isAvailable` | `BOOLEAN` | No | `false` | HTTP reachability and positive health response |
| `lastSuccessfulRequestAt` | `TIMESTAMP(3)` | Yes | `NULL` | Last successful sync timestamp |
| `lastFailedRequestAt` | `TIMESTAMP(3)` | Yes | `NULL` | Last error timestamp |
| `consecutiveFailures` | `INTEGER` | No | `0` | Outage threshold counter |
| `lastErrorCode` | `VARCHAR(50)` | Yes | `NULL` | Diagnostic code (`HTTP_429`, `TIMEOUT`, etc.) |
| `lastLatencyMs` | `INTEGER` | Yes | `NULL` | Latency in milliseconds |
| `environment` | `VARCHAR(20)` | No | - | Isolated environment |
| `checkedAt` | `TIMESTAMP(3)` | No | `CURRENT_TIMESTAMP` | Check evaluation timestamp |
| `createdAt` | `TIMESTAMP(3)` | No | `CURRENT_TIMESTAMP` | Record creation |
| `updatedAt` | `TIMESTAMP(3)` | No | - | Auto-updated on modification |

---

### Model 4: `anomaly_events` (Table: `anomaly_events`)
Forensic log preserving unmutated candidate observations flagged by the anomaly detector.

| Column | PostgreSQL Type | Nullable | Default | Purpose / Justification |
|---|---|---|---|---|
| `id` | `TEXT` | No | UUID v4 | Primary key |
| `provider` | `VARCHAR(50)` | No | - | Provider providing the abnormal tick |
| `eventType` | `VARCHAR(40)` | No | - | Classification (`LEGITIMATE_MARKET_SHOCK`, `ANOMALY_DISCORDANCE`) |
| `severity` | `VARCHAR(20)` | No | - | `INFO`, `WARNING`, `CRITICAL` |
| `action` | `VARCHAR(30)` | No | - | `ACCEPT`, `ACCEPT_VERIFIED`, `REJECT_SUSPICIOUS` |
| `originalPriceUSD` | `DECIMAL(12, 4)` | No | - | **Unmutated candidate spot price** |
| `referencePriceUSD` | `DECIMAL(12, 4)` | Yes | `NULL` | Preceding spot price baseline |
| `secondaryPriceUSD` | `DECIMAL(12, 4)` | Yes | `NULL` | Secondary provider quote for comparison |
| `changePercent` | `DECIMAL(8, 4)` | No | - | Percentage swing |
| `secondaryDiffPercent` | `DECIMAL(8, 4)` | Yes | `NULL` | Percentage discordance between providers |
| `sourceTimestamp` | `TIMESTAMP(3)` | No | - | Feed tick timestamp |
| `detectedAt` | `TIMESTAMP(3)` | No | `CURRENT_TIMESTAMP` | Detection timestamp |
| `verificationStatus` | `VARCHAR(40)` | No | - | Forensic state |
| `reasonAr` | `TEXT` | No | - | Arabic human-readable justification |
| `environment` | `VARCHAR(20)` | No | - | Data environment |
| `isSimulated` | `BOOLEAN` | No | `false` | Simulation flag |
| `metadata` | `JSONB` | Yes | `NULL` | Full upstream payload dump |
| `createdAt` | `TIMESTAMP(3)` | No | `CURRENT_TIMESTAMP` | Ingestion timestamp |

---

### Model 5: `ingestion_batches` (Table: `ingestion_batches`)
Audits feed polling and batch ingestion cycles.

| Column | PostgreSQL Type | Nullable | Default | Purpose / Justification |
|---|---|---|---|---|
| `id` | `TEXT` | No | UUID v4 | Primary key |
| `batchId` | `VARCHAR(100)` | No | - | Unique ingestion job identifier |
| `provider` | `VARCHAR(50)` | No | - | Provider queried |
| `market` | `VARCHAR(10)` | No | - | Target market |
| `sourceTimestamp` | `TIMESTAMP(3)` | Yes | `NULL` | Feed timestamp |
| `retrievedAt` | `TIMESTAMP(3)` | No | - | Retrival timestamp |
| `environment` | `VARCHAR(20)` | No | - | Environment tag |
| `isSimulated` | `BOOLEAN` | No | `false` | Simulation tag |
| `status` | `VARCHAR(30)` | No | - | `SUCCESS`, `VALIDATION_FAILED`, `ANOMALY_REJECTED` |
| `recordCount` | `INTEGER` | No | `0` | Processed rows |
| `errorMessage` | `TEXT` | Yes | `NULL` | Error details |
| `createdAt` | `TIMESTAMP(3)` | No | `CURRENT_TIMESTAMP` | Row creation |

---

## 2. Precision & Scale Review

1. **Spot Prices & Gram Prices (`DECIMAL(12, 4)`):**
   - Max representable value: `99,999,999.9999`.
   - Scale: 4 decimal places ($0.0001).
   - *Suitability:* Spot gold currently trades around $2,600 to $2,800/oz. A cap of nearly $100M per ounce allows for hyperinflationary spikes or massive structural currency shifts while preserving sub-cent calculation accuracy.
2. **Exchange Rates (`DECIMAL(14, 6)`):**
   - Max representable value: `99,999,999.999999`.
   - Scale: 6 decimal places.
   - *Suitability:* Sufficient to record precision for currencies pegged to USD (e.g. SAR at 3.750000, AED at 3.672500) as well as floating currencies (e.g. EGP at 50.123456).
3. **Percentages (`DECIMAL(8, 4)`):**
   - Max representable value: `9,999.9999%`.
   - Scale: 4 decimal places (0.0001%).
   - *Suitability:* Adequate for any market jump or anomaly delta.

---

## 3. Constraints, Unique Indexes & Deduplication

### Unique Constraints
1. **`historical_prices`:**
   ```sql
   CREATE UNIQUE INDEX "historical_prices_market_carat_sourceProvider_sourceTimesta_key" 
   ON "historical_prices"("market", "carat", "sourceProvider", "sourceTimestamp", "environment", "isSimulated");
   ```
   *Analysis:* Guarantees that the exact same observation for a given market, carat, provider, timestamp, and environment cannot produce duplicate rows. In `PrismaPriceHistoryRepository`, ingestion uses `upsert` targeting this constraint, providing idempotency.
2. **`provider_health`:**
   ```sql
   CREATE UNIQUE INDEX "provider_health_provider_environment_key" 
   ON "provider_health"("provider", "environment");
   ```
   *Analysis:* Each provider maintains exactly one current health status row per environment.
3. **`ingestion_batches`:**
   ```sql
   CREATE UNIQUE INDEX "ingestion_batches_batchId_key" ON "ingestion_batches"("batchId");
   ```
   *Analysis:* Prevents duplicate batch processing.

### Performance Indexes
- Composite index on `historical_prices(market, carat, environment, sourceTimestamp DESC)` supports bounded queries and pagination.
- Composite index on `price_snapshots(market, environment, sourceTimestamp DESC)` supports latest price lookups.
- Composite index on `anomaly_events(provider, environment, detectedAt DESC)` supports incident retrieval.

### Referential Integrity Note
The tables do not declare foreign keys between each other. This is an intentional design choice for time-series and event ingestion workloads to prevent row-locking contention during high-frequency writes. Auditability is maintained through matching timestamps and provider names.

---

## 4. Migration Safety & Greenfield Deployment

1. **Ordering & Safety:**
   - Single initial migration file: `prisma/migrations/20261122000000_init_persistent_infrastructure/migration.sql`.
   - Contains only non-destructive `CREATE TABLE` and `CREATE INDEX` statements.
   - Safe to apply to an empty (greenfield) PostgreSQL 16+ database.
2. **Idempotency Strategy:**
   - The SQL script does not use `CREATE TABLE IF NOT EXISTS`. Instead, it relies on Prisma's migration tracking table (`_prisma_migrations`).
   - Running `npx prisma migrate deploy` in a production pipeline is required to record the migration checksum.

---

## 5. Live Infrastructure Integration Status: UNVERIFIED

| Verification Item | Expected Behavior | Actual Audit Finding |
|---|---|---|
| **PostgreSQL Port 5432** | Listening on localhost or remote | ❌ Not active / Closed |
| **Migration Execution** | `prisma migrate deploy` creates 5 tables | ⚠️ **UNVERIFIED** (No database connection) |
| **Decimal Round-Trip** | High-precision decimals stored and read without float drift | ⚠️ **UNVERIFIED** against real PostgreSQL |
| **Concurrent Upserts** | Race-condition free deduplication under load | ⚠️ **UNVERIFIED** against real PostgreSQL |
| **Transaction Rollback** | Atomic abort of multi-row batch on simulated error | ⚠️ **UNVERIFIED** against real PostgreSQL |

**Finding:** While the Prisma schema and SQL migration DDL are technically sound and syntactically valid, **no live PostgreSQL migration has been executed**. The application's persistence layer has so far only been verified using in-memory test doubles (`InMemoryPriceHistoryRepository`, `InMemoryAnomalyAuditRepository`).
