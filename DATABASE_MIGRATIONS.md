# Database Migrations Policy & Runbook — Gold Price Platform (Phase 3)

**Engine:** PostgreSQL 16+  
**ORM Tool:** Prisma Migrate  
**Migration Directory:** `prisma/migrations/`

---

## 1. Migration Policy & Core Principles

1. **Explicit Versioned Migrations:** Production deployments must strictly use `prisma migrate deploy`. Never use `prisma db push` in production.
2. **Reviewable SQL Artifacts:** Every database change must generate a human-reviewable `.sql` file committed to source control.
3. **Zero Destructive Changes:** Migrations must not drop production tables or delete data columns without documented two-phase migrations (expand and contract pattern).
4. **Environment Isolation:** Migrations must preserve all environment partition indexes and uniqueness constraints.

---

## 2. Migration History

### `20261122000000_init_persistent_infrastructure`
- **Date Created:** 2026-11-22
- **Description:** Baseline initial migration defining core Phase 3 models:
  - `price_snapshots`: Table for market-level aggregated calculated prices.
  - `historical_prices`: Granular carat-level historical price repository with composite uniqueness deduplication constraint:
    `UNIQUE (market, carat, sourceProvider, sourceTimestamp, environment, isSimulated)`.
  - `provider_health`: Upstream API connectivity and error tracking table.
  - `anomaly_events`: Auditing table for anomalous market shocks and discordances.
  - `ingestion_batches`: Pipeline batch tracking table.
- **SQL Path:** `prisma/migrations/20261122000000_init_persistent_infrastructure/migration.sql`
- **Checksum Lock:** `prisma/migrations/migration_lock.toml`

---

## 3. Migration Commands & Runbook

### Local Development / CI Schema Validation
```bash
# Validate Prisma schema against model definitions
npx prisma validate

# Generate TypeScript client types
npx prisma generate
```

### Applying Migrations to PostgreSQL
```bash
# In production / staging environments
npx prisma migrate deploy

# Generating a new migration from schema changes
npx prisma migrate dev --name <migration_name>
```

---

## 4. Disaster Recovery & Rollback Strategy

1. **Forward Fix Strategy:** Because Prisma Migrate does not support automatic down migrations in PostgreSQL, rollbacks must be authored as explicit inverse forward migrations.
2. **Pre-Migration Backups:** Prior to running `prisma migrate deploy` in production, a point-in-time snapshot or `pg_dump` must be executed.
3. **Direct Connection Requirement:** When using connection poolers (such as PgBouncer or Supabase transaction poolers), `DIRECT_URL` must point to an unpooled direct PostgreSQL session connection (port 5432).
