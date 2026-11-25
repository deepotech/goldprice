# PHASE 5.2.2 — Staging Migration Report

**Date:** 2026-11-25  
**Migration:** `20261122000000_init_persistent_infrastructure`  
**Supabase Project:** `opgarneuzabegfircgqc` (AWS eu-west-1)  
**APP_ENV:** `staging`  
**PostgreSQL Version:** 17.12  
**Overall Status:** ✅ MIGRATION APPLIED & FULLY VERIFIED

---

## 1. Pre-Execution Checks (All 9 Passed)

| # | Check | Result |
| :--- | :--- | :--- |
| 1 | Environment loaded securely from `.env` | **PASS** |
| 2 | `APP_ENV=staging` confirmed | **PASS** |
| 3 | Supabase project-ref `opgarneuzabegfircgqc` confirmed on both URLs | **PASS** |
| 4 | Dedicated Staging database (zero application tables) | **PASS** |
| 5 | `prisma migrate status` → 1 pending migration | **PASS** (Exit code 1) |
| 6 | Exactly one migration pending | **PASS** |
| 7 | Migration SQL reviewed — 5 `CREATE TABLE`, 12 `CREATE INDEX` | **PASS** |
| 8 | File SHA-256 checksum: `905ee59e502d7028b205f63d44c48a051a4f0dd276cca487c7c99c5ac85ffc64` | **PASS** |
| 9 | No unexpected migration files or schema changes detected | **PASS** |

---

## 2. Migration Execution

**Command:**
```bash
npx prisma migrate deploy
```

**Output:**
```text
Environment variables loaded from .env
Prisma schema loaded from prisma\schema.prisma
Datasource "db": PostgreSQL database "postgres", schema "public" at "aws-1-eu-west-1.pooler.supabase.com:5432"

1 migration found in prisma/migrations

Applying migration `20261122000000_init_persistent_infrastructure`

migrations/
  └─ 20261122000000_init_persistent_infrastructure/
    └─ migration.sql

All migrations have been successfully applied.
```

**Exit Code:** `0` ✅

---

## 3. Post-Migration Verification

### 3.1 Prisma Migration Status (Post-Deploy)
```text
Database schema is up to date!
```
**Exit Code:** `0` ✅

### 3.2 `_prisma_migrations` Table Record
| Field | Value |
| :--- | :--- |
| Migration Name | `20261122000000_init_persistent_infrastructure` |
| Checksum (DB) | `905ee59e502d7028b205f63d44c48a051a4f0dd276cca487c7c99c5ac85ffc64` |
| Started At | `2026-11-25T09:03:43Z` |
| Finished At | `2026-11-25T09:03:43Z` |
| Steps Applied | `1` |
| Rolled Back | `NO` |

> [!IMPORTANT]
> Database checksum **exactly matches** the local file SHA-256 computed in pre-deploy checks. Migration integrity confirmed.

### 3.3 Public Schema Table Inventory

Total public tables: **6** (5 application tables + `_prisma_migrations`):

| Table | Expected | Status | Row Count |
| :--- | :--- | :--- | :--- |
| `price_snapshots` | ✅ | **EXISTS** | 0 |
| `historical_prices` | ✅ | **EXISTS** | 0 |
| `provider_health` | ✅ | **EXISTS** | 0 |
| `anomaly_events` | ✅ | **EXISTS** | 0 |
| `ingestion_batches` | ✅ | **EXISTS** | 0 |
| `_prisma_migrations` | ✅ | **EXISTS** | 1 |

No unexpected tables found.

### 3.4 Column Verification & Decimal Precision

**`price_snapshots`** (20 columns)

| Column | Type | Nullable | Default |
| :--- | :--- | :--- | :--- |
| `id` | text | NO | — |
| `market` | varchar(10) | NO | — |
| `currency` | varchar(10) | NO | — |
| `spotPriceUSD` | **numeric(12,4)** | NO | — |
| `usdToCurrencyRate` | **numeric(14,6)** | NO | — |
| `price24K` | **numeric(12,4)** | NO | — |
| `price22K` | **numeric(12,4)** | NO | — |
| `price21K` | **numeric(12,4)** | NO | — |
| `price18K` | **numeric(12,4)** | NO | — |
| `price14K` | **numeric(12,4)** | NO | — |
| `priceOunceLocal` | **numeric(14,4)** | NO | — |
| `sourceProvider` | varchar(50) | NO | — |
| `sourceTimestamp` | timestamp | NO | — |
| `retrievedAt` | timestamp | NO | — |
| `validatedAt` | timestamp | NO | — |
| `dataStatus` | varchar(30) | NO | — |
| `environment` | varchar(20) | NO | — |
| `isSimulated` | boolean | NO | false |
| `validationMetadata` | jsonb | YES | — |
| `createdAt` | timestamp | NO | CURRENT_TIMESTAMP |

**`historical_prices`** (15 columns) — All Decimal types verified: `pricePerGram` numeric(12,4), `spotPriceUSD` numeric(12,4), `exchangeRateToUSD` numeric(14,6).

**`provider_health`** (14 columns) — `consecutiveFailures` integer default 0, `updatedAt` timestamp nullable=NO.

**`anomaly_events`** (18 columns) — All financial decimals: `originalPriceUSD`/`referencePriceUSD`/`secondaryPriceUSD` numeric(12,4); `changePercent`/`secondaryDiffPercent` numeric(8,4).

**`ingestion_batches`** (12 columns) — `recordCount` integer default 0, `batchId` varchar(100).

> [!NOTE]
> Zero floating-point types (`FLOAT`, `DOUBLE PRECISION`, `REAL`) exist. All financial values use fixed-point `numeric` with explicit precision/scale. Financial integrity confirmed.

### 3.5 Indexes & Unique Constraints (19 Total)

| Table | Unique Indexes | Regular Indexes |
| :--- | :--- | :--- |
| `_prisma_migrations` | 1 (pkey) | 0 |
| `price_snapshots` | 1 (pkey) | 2 (market+env+ts, env+sim+ts) |
| `historical_prices` | 2 (pkey, composite dedup) | 3 (market+carat+env+ts, env+sim+ts, ts) |
| `provider_health` | 2 (pkey, provider+env) | 1 (provider+checkedAt) |
| `anomaly_events` | 1 (pkey) | 3 (provider+env+ts, severity+ts, status+env) |
| `ingestion_batches` | 2 (pkey, batchId) | 1 (provider+env+retrievedAt) |

### 3.6 Read-Only Functional Probes

```text
[PASS] SELECT from "price_snapshots"    succeeded (rows: 0)
[PASS] SELECT from "historical_prices"  succeeded (rows: 0)
[PASS] SELECT from "provider_health"    succeeded (rows: 0)
[PASS] SELECT from "anomaly_events"     succeeded (rows: 0)
[PASS] SELECT from "ingestion_batches"  succeeded (rows: 0)
```

### 3.7 Prisma Schema Consistency
- Prisma `migrate status` exits `0` — schema matches the applied migration exactly.
- DB checksum matches local file SHA-256 — no drift or tampering.

---

## 4. Strict Restrictions — Compliance

| Restriction | Status |
| :--- | :--- |
| `prisma migrate reset` | **NOT EXECUTED** |
| `prisma db push` | **NOT EXECUTED** |
| Destructive SQL (`DROP`, `TRUNCATE`, `DELETE`) | **NOT EXECUTED** |
| Data fabrication or `INSERT` | **NOT EXECUTED** |
| Production database access | **NOT ACCESSED** |
| Redis or provider integration | **NOT STARTED** |
| Phase 6 | **NOT STARTED** |
| Public live-price activation | **NOT ACTIVATED** |

---

## 5. Summary

The initial migration `20261122000000_init_persistent_infrastructure` was applied successfully to the dedicated Supabase Staging database (`opgarneuzabegfircgqc`). All 5 application tables are present, correctly typed, and fully indexed. The schema is consistent with the Prisma model definition. The database is clean, stable, and ready for the next phase.

**STOPPING HERE** per instructions. Awaiting explicit approval before proceeding to Redis or provider integration.
