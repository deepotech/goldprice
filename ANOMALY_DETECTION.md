# Anomaly Detection System
**Phase:** 2  
**Last Updated:** 2026-11-22  
**Location:** `src/domain/anomaly/anomaly-detector.ts`

---

## 1. Design Principle

Anomaly detection is a **verification mechanism**, not an unconditional rejection gate. Legitimate sudden market movements (geopolitical events, central bank actions, flash crashes) must be distinguished from corrupted feed data.

The original provider response and timestamps are **always preserved** in the audit log regardless of action taken.

## 2. Decision Tree

```
New price tick received
  │
  ├─ No previous observation? → ACCEPT (FIRST_TICK_ACCEPTED)
  │
  └─ Previous observation exists
       │
       ├─ Change ≤ 3.5%? → ACCEPT (NORMAL_ACCEPTED)
       │
       └─ Change > 3.5% (high volatility)
            │
            ├─ Secondary provider available?
            │    │
            │    ├─ Secondary diff ≤ 0.8%? → ACCEPT_VERIFIED (LEGITIMATE_MARKET_SHOCK)
            │    │   Both providers confirm the move → it's real
            │    │
            │    └─ Secondary diff > 0.8%? → REJECT_SUSPICIOUS (ANOMALY_DISCORDANCE)
            │        Providers disagree → corrupted tick, retain last valid
            │
            └─ No secondary provider → FLAG_FOR_VERIFICATION (REQUIRING_VERIFICATION)
                Price labeled as unconfirmed, NOT silently rejected or accepted
```

## 3. Thresholds

| Parameter | Default | Description |
|---|---|---|
| `maxNormalVolatilityPercent` | 3.5% | Threshold for triggering anomaly investigation |
| `maxSecondaryDiscordancePercent` | 0.8% | Max acceptable diff between providers for corroboration |

Both thresholds are configurable per `evaluateTick()` call.

## 4. Audit Log

Every anomalous tick is appended to the in-memory audit log with:
- Candidate price and previous price
- Change percent (precise to 3 decimal places)
- Secondary provider price and diff percent (if available)
- Full original raw payload (for forensic inspection)
- ISO 8601 evaluation timestamp

Audit log is **never silently cleared** in production. The `clearAuditLog()` method is provided for test isolation only.

## 5. Unresolved Issues

- **No persistent audit log storage:** Currently in-memory per process. For production, anomaly events should be written to a dedicated append-only audit table.
- **Market hours context:** The 3.5% threshold does not differentiate between liquid trading sessions and low-volume overnight windows where even legitimate 1% moves may warrant extra scrutiny.
