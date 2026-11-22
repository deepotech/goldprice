# Database Architecture — Gold Price Platform (Phase 3)

**Document Version:** 1.0.0  
**Phase:** Phase 3 (Database & Persistent Data Infrastructure)  
**Status:** Implemented & Verified

---

## 1. Architectural Strategy

The Gold Price Platform uses **PostgreSQL 16+** with **Prisma ORM (v6.4.1)** as its persistence foundation. The design prioritizes **financial accuracy, strict environment isolation, idempotent ingestion, and auditability**.

```mermaid
flowchart TD
    API[Next.js API Routes / App Router] --> Service[PricingService Coordinator]
    Service --> Cache[Shared Cache Adapter]
    Service --> Guard[Environment Guard]
    Service --> HistoryRepo[IPriceHistoryRepository]
    Service --> AnomalyRepo[IAnomalyAuditRepository]
    Service --> HealthRepo[IProviderHealthRepository]

    subgraph Persistence Layer
        HistoryRepo --> PrismaHistory[PrismaPriceHistoryRepository]
        AnomalyRepo --> PrismaAnomaly[PrismaAnomalyAuditRepository]
        HealthRepo --> PrismaHealth[PrismaProviderHealthRepository]
        PrismaHistory --> PrismaClient[Prisma Client Singleton]
        PrismaAnomaly --> PrismaClient
        PrismaHealth --> PrismaClient
        PrismaClient --> Postgres[(PostgreSQL 16+)]
    end

    subgraph Fallback / Test Layer
        HistoryRepo -.-> MemoryHistory[InMemoryPriceHistoryRepository]
        AnomalyRepo -.-> MemoryAnomaly[InMemoryAnomalyAuditRepository]
        HealthRepo -.-> MemoryHealth[InMemoryProviderHealthRepository]
    end
```

---

## 2. Server-Only Boundary & Singleton Pattern

- **File:** `src/lib/db/prisma.ts`
- **Enforcement:** Uses `import 'server-only'` to guarantee that Prisma Client and database connection logic are never compiled into client-side bundles.
- **Connection Management:** Global singleton prevents connection exhaustion during Next.js Hot Module Replacement (HMR) in development:
  ```typescript
  const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };
  export const prisma = globalForPrisma.prisma ?? createPrismaClient();
  if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
  ```
- **Configuration Check:** `isDatabaseConfigured()` inspects `DATABASE_URL` to determine whether database operations should run or fall back to in-memory adapters.

---

## 3. Financial Precision Strategy

JavaScript floating-point arithmetic (`Number`) is inherently vulnerable to binary representation errors (e.g. `0.1 + 0.2 !== 0.3`). The database schema strictly forbids floating-point types (`FLOAT`, `DOUBLE PRECISION`):

| Column Type | Precision & Scale | Usage |
|---|---|---|
| `DECIMAL(12, 4)` | 12 total digits, 4 decimal places | Spot price USD/oz, local carat prices per gram |
| `DECIMAL(14, 6)` | 14 total digits, 6 decimal places | Official peg and market currency exchange rates |
| `DECIMAL(8, 4)` | 8 total digits, 4 decimal places | Percentage changes and discrepancies |

---

## 4. Dual Implementation Pattern (PostgreSQL + In-Memory Fallback)

To ensure the platform can be developed, tested, and built without mandating a live local PostgreSQL instance:
1. **Prisma Repositories:** Production-grade PostgreSQL repositories (`PrismaPriceHistoryRepository`, `PrismaAnomalyAuditRepository`, `PrismaProviderHealthRepository`) use atomic transactions and upserts.
2. **In-Memory Repositories:** Standalone in-memory adapters (`InMemoryPriceHistoryRepository`, `InMemoryAnomalyAuditRepository`, `InMemoryProviderHealthRepository`) provide complete feature parity for testing and non-database environments.
3. **Repository Factories:** Dynamically select between Prisma and In-Memory based on `isDatabaseConfigured()`.

---

## 5. Implementation Status

- [x] **Prisma Client Singleton & Server Boundary:** Implemented and tested.
- [x] **Decimal Column Definitions:** Implemented in `schema.prisma` and migration SQL.
- [x] **Repository Factory Pattern:** Implemented and integrated.
- [ ] **Live Integration against Remote PostgreSQL Server:** Unverified (requires real PostgreSQL credentials; deferred to production deployment).
