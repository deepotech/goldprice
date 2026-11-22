# Price History Repository Implementation — Gold Price Platform (Phase 3)

**Domain Module:** `src/domain/history/`  
**Interface:** `IPriceHistoryRepository`  
**Implementations:**
- PostgreSQL: `src/domain/history/prisma-price-history-repository.ts`
- In-Memory Fallback: `src/domain/history/price-history-repository.ts`
- Factory Selector: `src/domain/history/history-repository-factory.ts`

---

## 1. Interface Contract

```typescript
export interface PriceHistoryRecord {
  id: string;
  countryCode: SupportedCountryCode;
  carat: SupportedCarat;
  pricePerGram: number;
  currency: string;
  spotPriceUSD: number;
  exchangeRateToUSD: number;
  provider: string;
  sourceTimestamp: string;
  retrievalTimestamp: string;
  validationStatus: HistoricalValidationStatus;
  environment?: DataEnvironment;
  isSimulated: boolean;
  metadata?: Record<string, unknown>;
}

export interface IPriceHistoryRepository {
  saveRecord(record: NewPriceHistoryRecord): Promise<PriceHistoryRecord>;
  saveBatch(records: Array<NewPriceHistoryRecord>): Promise<PriceHistoryRecord[]>;
  getHistory(options: HistoryQueryOptions): Promise<PriceHistoryRecord[]>;
  getRecordCount(isSimulated?: boolean, environment?: DataEnvironment): Promise<number>;
  clear(): Promise<void>;
}
```

---

## 2. Idempotency & Duplicate Prevention Strategy

### The Uniqueness Dilemma
Market data providers frequently deliver the same tick on repeated polling, or network retries re-send the same observation. Simply using auto-incrementing IDs or insertion timestamps leads to corrupted historical datasets with duplicated entries.

### Defensible Composite Key
An observation is uniquely identified by:
`[market, carat, sourceProvider, sourceTimestamp, environment, isSimulated]`

- **In Prisma:** Enforced by PostgreSQL composite unique index and handled via `upsert()`.
- **In In-Memory Repo:** Supported via `saveRecordIdempotent()`.
- **Outcome:** Re-submitting the exact same observation updates existing non-key fields (such as updated retrieval metadata) without creating duplicate historical rows.

---

## 3. Atomic Batch Persistence & Transactions

When a validated tick arrives, prices are calculated for five standard carats (24K, 22K, 21K, 18K, 14K). In `PrismaPriceHistoryRepository.saveBatch()`, all five records are persisted within a single **atomic database transaction** (`prisma.$transaction`). If any carat write fails, the entire transaction rolls back, preventing partial or inconsistent historical states.

---

## 4. Query Bounds & Pagination

To protect database performance and prevent denial-of-service via unbounded queries:
- `limit`: Automatically bounded between `1` and `200` (default: `50`).
- `offset`: Supported for offset-based pagination.
- `sinceTimestamp` & `untilTimestamp`: Bounded ISO-8601 date filters applied directly to the database index (`sourceTimestamp DESC`).
