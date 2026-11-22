# Provider Health Monitoring — Gold Price Platform (Phase 3)

**Module:** `src/domain/monitoring/`  
**Endpoint:** `/api/providers/health`  
**Database Table:** `provider_health`

---

## 1. Monitoring Scope & Objectives

The platform integrates upstream price data from external providers (GoldAPI.io, Metals-API). Continuous monitoring tracks:
1. **Connectivity & Latency:** Response round-trip time in milliseconds.
2. **Success & Outage Timestamps:** `lastSuccessfulRequestAt` and `lastFailedRequestAt`.
3. **Consecutive Failure Count:** Increments on error; resets to 0 on success.
4. **Error Classification:** Structured `ProviderErrorCode` (`NETWORK_ERROR`, `TIMEOUT`, `RATE_LIMITED`, `AUTHENTICATION_ERROR`, `API_ERROR`, `SCHEMA_VALIDATION_ERROR`, `NOT_CONFIGURED`).

---

## 2. Security & Zero Credential Leakage

Under no circumstances are API keys, authorization tokens, or sensitive headers stored in `provider_health` or exposed through `/api/providers/health`.
- Public endpoint returns provider name, status (`READY` / `NOT_CONFIGURED` / `DEGRADED`), latency, and consecutive failures.
- `isConfigured` indicates whether credentials exist in environment without revealing any characters of the key.

---

## 3. Persistence Architecture

- **PostgreSQL Table:** `provider_health`
- **Unique Constraint:** `UNIQUE (provider, environment)`
- **Repositories:**
  - `PrismaProviderHealthRepository`: Performs upsert operations keyed on provider and environment.
  - `InMemoryProviderHealthRepository`: Memory-backed map for unit tests and local development.
  - `provider-health-factory.ts`: Selects active repository.
