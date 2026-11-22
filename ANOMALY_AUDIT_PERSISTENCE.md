# Anomaly Audit Persistence Specification — Gold Price Platform (Phase 3)

**Module:** `src/domain/anomaly/`  
**Interface:** `IAnomalyAuditRepository`  
**Implementations:**
- PostgreSQL: `src/domain/anomaly/prisma-anomaly-repository.ts`
- In-Memory Fallback: `src/domain/anomaly/in-memory-anomaly-repository.ts`
- Factory Selector: `src/domain/anomaly/anomaly-repository-factory.ts`

---

## 1. Objective & Immutability Principle

When the anomaly detector flags a price jump (> 3.5%) or multi-provider discordance, the system must **never silently mutate, smooth, or replace the candidate price**.

Instead, the candidate observation must be preserved in its exact original form for forensic auditing, legal compliance, and algorithm tuning.

---

## 2. Persisted Event Schema

```typescript
export interface PersistedAnomalyEvent {
  id: string;
  provider: string;
  eventType: AnomalyStatus;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  action: AnomalyAction;
  originalPriceUSD: number;         // Candidate abnormal spot price (UNMUTATED)
  referencePriceUSD?: number;       // Baseline prior valid price
  secondaryPriceUSD?: number;       // Disagreeing or confirming secondary provider
  changePercent: number;            // Jump percentage
  secondaryDiffPercent?: number;    // Multi-provider discordance percentage
  sourceTimestamp: string;          // Original tick timestamp
  detectedAt: string;               // Evaluation timestamp
  verificationStatus: string;       // Forensic state
  reasonAr: string;                 // Arabic explanation
  environment: DataEnvironment;     // PRODUCTION, DEVELOPMENT, SIMULATED
  isSimulated: boolean;
  metadata?: Record<string, unknown>; // Preserved raw feed response payload
}
```

---

## 3. Workflow Integration & Error Handling

In `PricingService.getCurrentPrices()`:
1. `defaultAnomalyDetector.evaluateTick()` runs on candidate spot price.
2. If `anomalyReport.isAnomaly` is true (either a verified shock or a rejected tick), `anomalyRepo.saveEvent()` persists the event asynchronously.
3. If anomaly persistence fails (e.g. database down), the pricing engine logs the audit error but does not publish a rejected tick. If action is `REJECT_SUSPICIOUS`, the tick is rejected regardless of database state, falling back safely to stale cache.

---

## 4. Privacy & Public API Isolation

Anomaly audit logs and raw payload dumps are **strictly internal**. Public API endpoints (`/api/prices/current`, `/api/prices/history`) never expose internal anomaly logs or provider payload structures. Public endpoints only expose a boolean alert flag (`hasAnomalyAlert: true`).
