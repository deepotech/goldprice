# Phase 3.2 — Production Simulation Guard & API Security Hardening

**Phase:** Phase 3.2  
**Date:** November 23, 2026  
**Status:** Completed & Formally Verified  
**Target Repository:** Gold Price Platform  
**Scope:** Server-Side Simulation Guard, API Route Security Hardening & Regression Suite  

---

## 1. The Original Vulnerability

During the Phase 3.1 independent audit, an environment isolation gap was discovered:
- The public HTTP API routes (`/api/prices/current` and `/api/prices/history`) parsed the query parameter `simulate=true` (`searchParams.get('simulate') === 'true'`).
- The routes forwarded `simulate=true` directly to `PricingService.getCurrentPrices({ forceSimulation: true })` and `PriceHistoryRepository.getHistory({ includeSimulated: true, environment: 'SIMULATED' })`.
- Neither the route handlers nor the domain service checked whether the server was executing in a `PRODUCTION` runtime (`process.env.APP_ENV === 'production'` or `process.env.NODE_ENV === 'production'`).
- In `src/domain/environment/environment-guard.ts`, `resolveCurrentEnvironment(isSimulated?: boolean)` contained an inverted priority check:
  ```typescript
  // INSECURE ORIGINAL LOGIC:
  if (isSimulated) {
    return 'SIMULATED'; // Overrode server environment regardless of APP_ENV!
  }
  ```
- **Security Impact:** If deployed to production, an external caller could append `?simulate=true` to public API endpoints and receive synthetic development fixtures instead of live financial market data, or query development simulated records, undermining legal integrity, pricing confidence, and regulatory compliance.

---

## 2. The Production Guard Implementation

A multi-layered server-side guard was implemented to permanently eliminate this vulnerability:

### Layer 1: Domain Type & Exception Contract
In `src/domain/environment/types.ts`:
```typescript
export class SimulationBlockedInProductionError extends EnvironmentIsolationError {
  constructor(message = 'Simulation mode is not permitted in production environment') {
    super(message);
    this.name = 'SimulationBlockedInProductionError';
  }
}
```

### Layer 2: Centralized Simulation Guard & Safe Parsing
In `src/domain/environment/environment-guard.ts`:
1. **`assertSimulationAllowed(simulateRequested?: boolean)`:**
   - Evaluates `process.env.APP_ENV || process.env.NODE_ENV`.
   - If server environment is `PRODUCTION` or `PROD` and `simulateRequested` is `true`, throws `SimulationBlockedInProductionError` immediately.
2. **`validateSimulationParam(rawParam: unknown): boolean`:**
   - Validates that the input is a string equal to `'true'` (case-insensitive).
   - If true, calls `assertSimulationAllowed(true)` which enforces the production block.
   - Any absent, empty, or non-boolean input (`null`, `undefined`, `'foo'`, `'1'`) fails safe and deterministically returns `false`.
3. **`resolveCurrentEnvironment(isSimulated?: boolean)` Fixed:**
   - Server production environment is evaluated first and made immutable:
   ```typescript
   export function resolveCurrentEnvironment(isSimulated?: boolean): DataEnvironment {
     const appEnv = process.env.APP_ENV || process.env.NODE_ENV;
     const upper = appEnv ? appEnv.toUpperCase() : 'DEVELOPMENT';
     const isServerProduction = upper === 'PRODUCTION' || upper === 'PROD';

     if (isServerProduction) {
       if (isSimulated) {
         throw new SimulationBlockedInProductionError();
       }
       return 'PRODUCTION';
     }

     if (isSimulated) {
       return 'SIMULATED';
     }

     if (upper === 'SIMULATED' || upper === 'TEST') {
       return 'SIMULATED';
     }

     return 'DEVELOPMENT';
   }
   ```

### Layer 3: Domain Service Defense-in-Depth
In `src/domain/pricing/pricing-service.ts`:
- At the entry of `getCurrentPrices(options)`:
  ```typescript
  const isSimulated = options?.forceSimulation ?? false;
  assertSimulationAllowed(isSimulated);
  ```
- Ensures that even programmatic internal calls cannot trigger simulated prices when the server is in production.

### Layer 4: API Route Boundaries (HTTP 403 Forbidden)
All four API routes enforce the guard:
- **`GET /api/prices/current`**: Validates `simulate` query parameter. If in production + `simulate=true`, rejects before calculation, caching, or provider calls, returning `HTTP 403`:
  ```json
  {
    "success": false,
    "error": {
      "code": "SIMULATION_NOT_ALLOWED",
      "message": "Simulation mode is not permitted in production environment"
    }
  }
  ```
- **`GET /api/prices/history`**: Validates `simulate` query parameter. Rejects simulation in production with `HTTP 403`. In normal production mode, strictly forces `environment: 'PRODUCTION'` and `includeSimulated: false`.
- **`GET /api/prices/status`**: Validates `simulate` query parameter. Rejects simulation in production with `HTTP 403`.
- **`GET /api/providers/health`**: Accepts optional request with query parameter validation. Rejects simulation in production with `HTTP 403`.

---

## 3. Cache & Storage Non-Contamination

When a simulation request is rejected in production:
1. **Zero Execution:** The pricing service, calculation engine, upstream providers, and database repositories are never called.
2. **Zero Cache Poisoning:** `cache.set` is never invoked. Production cache keys (`production:gold:prices:sa`) remain untouched.
3. **Namespace Isolation:** Simulated cache entries always use the `simulated:` prefix; production queries only access `production:` keys.
4. **Stale Fallback Isolation:** Stale fallback reads only query within the isolated namespace of the active environment. Stale production lookups can never return simulated cached ticks.

---

## 4. Regression Test Suite Results

A dedicated regression suite was added in `tests/security_production_guard.test.ts` (23 tests):

| Test Group | Tests | Result | Notes |
|---|:---:|:---:|---|
| **Domain Guard Unit Tests** | 5 | ✅ PASSED | Asserts `assertSimulationAllowed`, `validateSimulationParam`, and `resolveCurrentEnvironment`. |
| **GET /api/prices/current** | 5 | ✅ PASSED | Verifies 403 rejection in prod, case-insensitivity, normal prod flow, and non-prod preservation. |
| **GET /api/prices/history** | 4 | ✅ PASSED | Verifies 403 rejection in prod, simulate=false handling, and dev preservation. |
| **GET /api/prices/status** | 3 | ✅ PASSED | Verifies 403 rejection in prod, normal status flow, and dev simulation. |
| **GET /api/providers/health** | 3 | ✅ PASSED | Verifies 403 rejection in prod, normal health flow, and parameter-less backwards compatibility. |
| **Cache & Invocation Isolation** | 3 | ✅ PASSED | Verifies cache key partitioning, zero service calls on rejection, and PricingService guard. |
| **Total New Regression Tests** | **23** | **100% Passing** | |

### Test Suite Totals:
- Existing tests: **139 passed**
- New regression tests: **23 passed**
- Total test count: **162 passed (14 test files)**

---

## 5. Remaining Limitations & Infrastructure Status

1. **Persistent Infrastructure Still Unconnected:**
   - As established in Phase 3.1, real PostgreSQL migrations and real Redis TCP connections remain **UNVERIFIED**.
   - No live database or cache was required or connected for this security hardening phase.
   - All tests in this phase use in-memory test doubles (`InMemoryCacheAdapter`, `InMemoryPriceHistoryRepository`) and mock requests (`NextRequest`).
2. **Phase 4 Boundary:**
   - Phase 4 has **NOT** been started.
   - Real GoldAPI / Metals-API credentials have not been configured.
   - No paid infrastructure has been purchased.
