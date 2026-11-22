# Price History Schema
**Phase:** 2  
**Last Updated:** 2026-11-22  
**Location:** `src/domain/history/`

---

## 1. Record Schema

Each historical observation retains all source metadata required for auditing, forensic verification, and regulatory traceability.

```typescript
interface PriceHistoryRecord {
  id: string;                              // Unique record identifier
  countryCode: SupportedCountryCode;       // SA | AE | KW | EG
  carat: SupportedCarat;                   // 24 | 22 | 21 | 18 | 14
  pricePerGram: number;                    // Rounded display price (SAR)
  currency: string;                        // 'SAR'
  spotPriceUSD: number;                    // Original upstream XAU/USD spot
  exchangeRateToUSD: number;               // Rate used for conversion
  provider: string;                        // 'GoldAPI.io' | 'Metals-API' | ...
  sourceTimestamp: string;                 // ISO 8601 — when market tick occurred
  retrievalTimestamp: string;              // ISO 8601 — when server retrieved it
  validationStatus: 'VALIDATED' | 'ANOMALY_FLAGGED' | 'REJECTED';
  isSimulated: boolean;                    // MUST be true for all test data
  metadata?: Record<string, unknown>;      // Optional provider-specific extras
}
```

## 2. Simulated vs. Production Data Isolation

> [!CAUTION]
> Simulated (`isSimulated: true`) and production (`isSimulated: false`) records are stored in **separate internal partitions** and can never be mixed. All queries default to `includeSimulated: false`. Explicitly passing `includeSimulated: true` is required to query development/test data.

This isolation prevents:
- Simulated data contaminating historical charts shown to users
- Price anomaly detection trained on fixture data
- Compliance audits finding mixed provenance records

## 3. Future PostgreSQL Migration Schema

When a database is introduced, the recommended table structure is:

```sql
CREATE TABLE price_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code    VARCHAR(2) NOT NULL,
  carat           SMALLINT NOT NULL CHECK (carat IN (24, 22, 21, 18, 14)),
  price_per_gram  NUMERIC(12, 4) NOT NULL,
  currency        VARCHAR(10) NOT NULL DEFAULT 'SAR',
  spot_price_usd  NUMERIC(12, 4) NOT NULL,
  exchange_rate   NUMERIC(10, 6) NOT NULL,
  provider        VARCHAR(100) NOT NULL,
  source_ts       TIMESTAMPTZ NOT NULL,
  retrieval_ts    TIMESTAMPTZ NOT NULL,
  validation_status VARCHAR(20) NOT NULL DEFAULT 'VALIDATED',
  is_simulated    BOOLEAN NOT NULL DEFAULT FALSE,
  metadata        JSONB,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Critical: Prevents cross-contamination queries
CREATE INDEX idx_price_history_live ON price_history (country_code, carat, source_ts)
  WHERE is_simulated = FALSE;

CREATE INDEX idx_price_history_simulated ON price_history (country_code, carat, source_ts)
  WHERE is_simulated = TRUE;
```

## 4. Unresolved Issues

- **Historical charts disabled:** Per Phase 2 rules, public historical price charts will not be displayed until data availability and GoldAPI/Metals-API usage rights for historical feeds are confirmed.
- **No migration tool configured yet:** Prisma or Drizzle ORM integration is deferred to Phase 3 when a production database is provisioned.
- **Data retention policy:** Retention window for raw tick history (e.g. 90 days vs. indefinite) has not been legally defined.
