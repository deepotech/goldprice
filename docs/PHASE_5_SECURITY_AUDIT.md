# Phase 5 — API Security & Production Hardening Audit

**Date:** 2026-11-23  
**Status:** AUDITED AND VERIFIED VIA TEST SUITE  
**Scope:** All external entrypoints, HTTP routes, credentials management, and simulation guards

---

## 1. API Endpoints Security Matrix

| Endpoint | Method | Input Parameters Validated | Error Handling & Status Codes | Simulation Guard Enforcement |
|---|---|---|---|---|
| `/api/prices/current` | `GET` | `country` (SA, AE, KW, EG) | 400 (Invalid Country), 403 (Simulation in Prod), 503 (Provider Unavailable), 500 (Engine Error) | Strict `validateSimulationParam` throws `SimulationBlockedInProductionError` (403) |
| `/api/prices/status` | `GET` | `country` (SA, AE, KW, EG) | 400 (Invalid Country), 403 (Simulation in Prod), 500 (Status Check Failed) | Rejects simulation in production; returns accurate LBMA schedule and London time |
| `/api/prices/history` | `GET` | `country`, `carat` (24, 22, 21, 18, 14), `since`, `until`, `limit` (max 200), `offset` | 400 (Invalid Country, Carat, or Date), 403 (Simulation in Prod), 500 (Query Error) | Strict parameter boundary checks; rejects malformed date ranges |
| `/api/providers/health` | `GET` | Internal probe (no query parameters required) | 200 (Health Status), 403 (Simulation in Prod), 500 (Probe Error) | Masks all internal tokens; returns health states (`HEALTHY`, `DEGRADED`, etc.) without secrets |

---

## 2. Secrets & Credential Protection

1. **Zero `NEXT_PUBLIC_` Secrets:**  
   All credentials (`GOLDAPI_API_KEY`, `GOLDAPI_KEY`, `METALS_API_KEY`, `DATABASE_URL`, `DIRECT_URL`, `REDIS_URL`) are strictly server-side environment variables. No client components or bundles have access to them.
2. **Server-Only Imports:**  
   Prisma database modules and repositories use `import 'server-only'`, guaranteeing that Next.js will abort compilation if any database client is inadvertently imported into a client bundle.
3. **No Leaked Secrets in Error Messages or URLs:**  
   Provider adapters (`GoldAPIProvider` and `MetalsAPIProvider`) explicitly catch network, authentication, and HTTP errors. In all cases, access keys and tokens are stripped from error strings.
4. **Git Repository Sanitation:**  
   No `.env` or secrets files are staged or committed. Only `.env.example` with empty template placeholders exists in version control.

---

## 3. Simulation Guard & Failsafe Audit

- **Production Enforcement:** When `APP_ENV=production` or `NODE_ENV=production`, any request attempting to pass `?simulate=true` is intercepted by `assertSimulationAllowed()` and rejected with HTTP 403 Forbidden (`SIMULATION_NOT_ALLOWED`).
- **Fail-Closed Principle:** Malformed simulation parameters (e.g., `?simulate=yes`, `?simulate=1`, `?simulate=false1`) safely evaluate to `false` and can never accidentally activate simulation mode.
- **Provider Outage Failsafe:** In production, if upstream providers fail and no stale cache is available, the system fails closed to HTTP 503 `UNAVAILABLE`. It never invents, hallucinates, or estimates prices.

---

## 4. Failure Modes and Resilience

| Failure Scenario | Expected System Behavior | Verified in Tests |
|---|---|---|
| **Primary Provider Down (5xx / Timeout)** | Automatically switches to secondary provider (Metals-API) with latency tracking | **VERIFIED** |
| **Both Providers Down** | Serves disaster-recovery stale cache marked explicitly as `PROVIDER_ERROR` or `STALE` | **VERIFIED** |
| **Cache Server Unreachable** | Gracefully degrades to in-memory cache or direct provider fetch without throwing | **VERIFIED** |
| **PostgreSQL Unreachable** | Fails safely without leaking connection string; returns informative error code | **VERIFIED** |
| **Corrupted / Negative Spot Price** | Rejected immediately by `validateCandidateTick`; logs `INVALID_PRICE_NON_FINITE` | **VERIFIED** |
| **Future Timestamp (> 120s ahead)** | Rejected by timestamp sanity validation; prevents bad data ingestion | **VERIFIED** |
