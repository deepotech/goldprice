# Market Hours & Daylight Saving Time (DST) Specification — Gold Price Platform (Phase 3)

**Module:** `src/domain/status/data-status-manager.ts`  
**Reference Venue:** Global Over-The-Counter (OTC) Spot Gold & Interbank Market (London Reference Clock)  
**Timezone:** `Europe/London` (via standard `Intl.DateTimeFormat`)

---

## 1. Market Scope & Venue Distinction: Global OTC Spot vs. LBMA Benchmark

It is essential to distinguish between the two primary gold market concepts:

1. **LBMA Gold Price (Settlement Benchmark):**
   - The London Bullion Market Association (LBMA) Gold Price is a **twice-daily electronic auction** administered by ICE Benchmark Administration (IBA).
   - Occurs strictly at **10:30 AM (AM Fix)** and **3:00 PM (PM Fix)** London local time on London business days.
   - It is *not* a continuous 24-hour exchange and does not operate on Friday nights or Sundays.

2. **Global 24/5 OTC Spot Gold Market (Implemented Schedule):**
   - Continuous over-the-counter (OTC) spot gold trading between international bullion banks, liquidity providers, and retail brokers (XAU/USD).
   - This market operates continuously approximately 24 hours a day from Sunday evening through Friday evening, aligned with London, New York (COMEX), Zurich, and Asian financial centers.
   - **Implemented Schedule:** Closes Friday at 21:00 London local time and re-opens Sunday at 22:00 London local time.

The schedule in `src/domain/status/data-status-manager.ts` governs this **broader 24/5 Global OTC Spot Gold schedule** using `Europe/London` as the authoritative timezone anchor.

---

## 2. The DST Limitation Resolved

In Phase 2, `isGlobalGoldMarketClosed()` used fixed UTC times:
- Friday close: 21:00 UTC
- Sunday open: 22:00 UTC

As identified in `PHASE_2_AUDIT_REPORT.md`, London observes **Greenwich Mean Time (GMT, UTC+0)** in winter and **British Summer Time (BST, UTC+1)** in summer.
- During BST (late March to late October), Friday 21:00 London time corresponds to **20:00 UTC**.
- Using a fixed 21:00 UTC close meant that in summer, the market was closed for an hour before the system recognized it.

**Phase 3 Resolution:**  
`src/domain/status/data-status-manager.ts` now uses `Intl.DateTimeFormat` with `timeZone: 'Europe/London'` to evaluate London local time dynamically, accounting for UK DST transitions with exact precision.

---

## 2. Market Schedule Rules

| Event | London Local Time | Winter (GMT, UTC+0) | Summer (BST, UTC+1) |
|---|---|---|---|
| **Friday Market Close** | Friday 21:00 | 21:00 UTC | 20:00 UTC |
| **Saturday Market** | All Day Closed | Closed | Closed |
| **Sunday Market Open** | Sunday 22:00 | 22:00 UTC | 21:00 UTC |
| **Mon — Thu Market** | 24 Hours Open | Open | Open |

---

## 3. Precedence Order & Separation of Concerns

A closed market must not mask poor data quality or provider failure. Phase 3 separates:
1. **Market Schedule State:** `MARKET_OPEN` | `MARKET_CLOSED`
2. **Data Quality State:** `HEALTHY` | `DELAYED` | `STALE` | `PROVIDER_ERROR` | `SIMULATED` | `UNAVAILABLE`

### Precedence in `deriveDataFreshnessStatus`:
1. `SIMULATED`: Explicit testing fixture flag (highest priority).
2. `UNAVAILABLE`: Complete absence of data.
3. `PROVIDER_ERROR`: Upstream outage or failure with retained fallback. **Must never be masked by MARKET_CLOSED.**
4. `STALE`: Observation older than 72 hours (older than a full weekend). A closed market cannot validate multi-day old data.
5. `MARKET_CLOSED`: Valid weekend closing price from the preceding trading session.
6. `LIVE`: Open market with source age ≤ 120 seconds.
7. `DELAYED`: Open market with source age ≤ 1800 seconds.

---

## 4. Test Verification Summary

Covered by 10 comprehensive tests in `tests/phase3_infrastructure.test.ts` (GROUP 6):
- Friday 20:59 UTC winter: OPEN.
- Friday 21:00 UTC winter: CLOSED.
- Friday 19:59 UTC summer: OPEN.
- Friday 20:00 UTC summer: CLOSED.
- Sunday 21:59 UTC winter: CLOSED.
- Sunday 22:00 UTC winter: OPEN.
- Sunday 20:59 UTC summer: CLOSED.
- Sunday 21:00 UTC summer: OPEN.
- Stale data (> 72h) during weekend: returns `STALE`.
- Provider failure during weekend: returns `PROVIDER_ERROR`.
