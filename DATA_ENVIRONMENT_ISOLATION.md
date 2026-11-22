# Data Environment Isolation Policy — Gold Price Platform (Phase 3)

**Document Version:** 1.0.0  
**Phase:** Phase 3  
**Status:** Implemented & Formally Verified

---

## 1. Overview & Threat Model

The Gold Price Platform handles financial reference prices. Accidental mixing of local test fixtures (`SIMULATED`), development staging data (`DEVELOPMENT`), and live real-money market observations (`PRODUCTION`) would cause severe legal, financial, and reputational liability.

To eliminate this risk, **isolation is enforced across seven independent layers**:

```
Layer 1: Type & Domain Guard (validateDataEnvironment, assertRecordEnvironmentMatch)
Layer 2: Database Storage & Partitioning (environment VARCHAR, isSimulated BOOLEAN)
Layer 3: Database Constraints (Unique constraints include environment & isSimulated)
Layer 4: Cache Key Namespaces (production:key vs simulated:key)
Layer 5: Repository Query Filtering (Fail-closed filtering)
Layer 6: API Request & Parameter Validation (Explicit simulate=true query isolation)
Layer 7: Automated Unit & Integration Boundary Tests
```

---

## 2. Permitted Environments & Rules

```typescript
export type DataEnvironment = 'PRODUCTION' | 'DEVELOPMENT' | 'SIMULATED';
```

### Core Invariants:
1. **Fail Closed:** Any missing, null, undefined, or unrecognized environment parameter throws `EnvironmentIsolationError`. It is never silently defaulted to `'PRODUCTION'`.
2. **Simulation Boundary:** A record in `'SIMULATED'` environment MUST have `isSimulated: true`. A record in `'PRODUCTION'` environment MUST have `isSimulated: false`. Any mismatch triggers an immediate integrity exception.
3. **Cache Partitioning:** Cache keys are strictly namespaced using `buildIsolatedCacheKey(environment, key)`. For example:
   - Production: `production:gold:prices:sa`
   - Simulation: `simulated:gold:prices:sa`
   - It is impossible for a simulation write to overwrite a production cached price.
4. **API Segregation:** `/api/prices/current` and `/api/prices/history` evaluate `simulate=true`. When `simulate=false` (default), queries filter strictly by `isSimulated: false` and `environment: 'PRODUCTION'`.

---

## 3. Database-Level Enforcement

In PostgreSQL (`schema.prisma`):
- `historical_prices`:
  `@@unique([market, carat, sourceProvider, sourceTimestamp, environment, isSimulated])`
- `price_snapshots`:
  `@@index([environment, isSimulated, sourceTimestamp(sort: Desc)])`
- `provider_health`:
  `@@unique([provider, environment])`
- `anomaly_events`:
  `@@index([provider, environment, detectedAt(sort: Desc)])`

Even if a malicious or buggy query attempts to write a simulated observation with a production provider name and timestamp, it cannot overwrite or replace production rows because `environment` and `isSimulated` are part of the unique composite key.

---

## 4. Test Verification Summary

The test suite in `tests/phase3_infrastructure.test.ts` (GROUP 2) verifies:
- Invalid environment strings throw `EnvironmentIsolationError`.
- Null/empty environment parameters fail closed.
- Production queries reject simulated records.
- Cross-environment cache collision attempts produce distinct keys.
