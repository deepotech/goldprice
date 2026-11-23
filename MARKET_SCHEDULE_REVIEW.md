# Market Schedule, DST Implementation & Venue Scope Review — Phase 3.1

**Audit Target:** `src/domain/status/data-status-manager.ts` & `MARKET_HOURS_AND_DST.md`  
**Timezone Reference:** `Europe/London` (via standard `Intl.DateTimeFormat`)  
**Audit Status:** Technical Schedule Logic Verified; Market Scope Clarification Formally Documented  

---

## 1. Daylight Saving Time (DST) & London Clock Implementation

### Technical Audit of `getLondonMarketTime()`:
- **Timezone Anchor:** Dynamically evaluates `Europe/London` using `Intl.DateTimeFormat`.
- **UK DST Transition Coverage:**
  - **Winter (GMT, UTC+0):** Last Sunday of October to last Sunday of March.
  - **Summer (BST, UTC+1):** Last Sunday of March to last Sunday of October.
- **Verification of Hours:**
  | Event | London Local Time | Winter (GMT, UTC+0) | Summer (BST, UTC+1) | Verified in Tests |
  |---|---|---|---|:---:|
  | **Friday Close** | Friday 21:00 London | 21:00 UTC | 20:00 UTC | ✅ Tests 1–4 passed |
  | **Saturday** | All Day Closed | All Day Closed | All Day Closed | ✅ Passed |
  | **Sunday Open** | Sunday 22:00 London | 22:00 UTC | 21:00 UTC | ✅ Tests 5–7 passed |
  | **Mon – Thu** | 24 Hours Open | 24 Hours Open | 24 Hours Open | ✅ Passed |

---

## 2. Separation of Market State vs. Data Quality

In Phase 2, a closed market masked provider failures and stale observations. Phase 3 separates these concerns cleanly:

1. **Market Schedule State:**
   - Either `MARKET_OPEN` or `MARKET_CLOSED`.
   - Determined strictly by London local clock and the calendar.
2. **Data Quality State:**
   - Evaluated independently: `HEALTHY` | `DELAYED` | `STALE` | `PROVIDER_ERROR` | `SIMULATED` | `UNAVAILABLE`.
3. **Precedence Hierarchy in `deriveDataFreshnessStatus()`:**
   ```
   1. SIMULATED (explicit fixture)
   2. UNAVAILABLE (no valid tick)
   3. PROVIDER_ERROR (upstream failure with retained fallback — NOT masked by weekend)
   4. STALE (> 72 hours age — NOT masked by weekend)
   5. MARKET_CLOSED (valid weekend closing observation)
   6. LIVE (age <= 120s during open market)
   7. DELAYED (age <= 1800s during open market)
   ```

### Specific Audit Verifications:
- **Stale Data during Market Closure:** A price tick older than 72 hours evaluated on Saturday returns `STALE`, not `MARKET_CLOSED`. (Verified by test GROUP 6 #9).
- **Provider Failure during Market Closure:** When upstream providers report errors during the weekend, the status returns `PROVIDER_ERROR`, preventing outages from hiding behind market closure. (Verified by test GROUP 6 #10).

---

## 3. Critical Venue Scope Review: LBMA Benchmark vs. Global OTC Spot Gold

### The Issue:
Documentation in early Phase 2/3 drafts stated:
> *"Reference Venue: London Bullion Market Association (LBMA) & Global OTC Spot Market"*  
> *"Checks whether global precious metals spot markets (LBMA / COMEX) are closed for the weekend."*

### Critical Financial Reality:
1. **The LBMA Gold Price is NOT a 24-Hour Continuous Market:**
   - The LBMA Gold Price (administered by ICE Benchmark Administration) is a **twice-daily benchmark auction**:
     - LBMA Gold Price AM: **10:30 London Time**
     - LBMA Gold Price PM: **15:00 London Time**
   - It only takes place on London business days (Monday–Friday, excluding UK bank holidays).
   - There is no LBMA session trading continuously until 21:00 on Friday or opening on Sunday evening.
2. **What the Implemented Schedule Actually Represents:**
   - The implemented schedule (Friday 21:00 London close to Sunday 22:00 London open, 24-hour weekday trading) represents the **Global 24/5 Over-The-Counter (OTC) Interbank Spot Gold Market** (XAU/USD).
   - This continuous market is driven by global bullion dealers and banks across Tokyo, Sydney, London, and New York (COMEX).
   - The 21:00 London close closely coincides with the New York electronic session close (17:00 EST/EDT) on Friday, and Sunday 22:00 London coincides with the opening of Asian/Sydney trading on Monday morning.

### Documentation Rectification:
`MARKET_HOURS_AND_DST.md` has been updated to explicitly clarify that the platform's continuous pricing schedule reflects the **Global OTC Spot Gold market**, using London local time as the standardized international reference clock, and does not represent the twice-daily discrete LBMA benchmark auction hours. The programmatic schedule rules remain intact.

---

## 4. Remaining Verification Requirements for Future Phases

As audited in Phase 3.2, market opening and closing hours remain unchanged in this phase. The following requirements must be verified against live upstream vendor documentation before claiming complete market schedule fidelity:

1. **Exact Provider & Instrument Trading Calendar:**
   - GoldAPI.io and Metals-API report specific instruments (`XAU/USD`, `XAU/SAR`, etc.). The precise cutoff times of each upstream provider's feed must be mapped directly against their official API service level agreements (SLAs).
2. **Venue Disambiguation:**
   - Distinguish formally between:
     - **LBMA Benchmark Auctions:** Discrete settlements (10:30 and 15:00 London time).
     - **Global OTC Interbank Spot:** Continuous 24/5 liquidity network.
     - **CME/COMEX Gold Futures:** NY Mercantile Exchange session rules and daily maintenance halts (e.g. 17:00–18:00 ET).
3. **London vs. New York DST Transition Asynchrony:**
   - The US and UK transition to and from Daylight Saving Time on different calendar weekends (US typically changes in early March and early November; the UK changes on the last Sundays of March and October). During the 1–3 week transition windows ("shoulder periods"), the time difference between London and New York shifts from 5 hours to 4 hours. Market opening logic must account for this shift if COMEX settlement is adopted as a primary closing signal.
4. **Avoidance of Universal Schedule Claims:**
   - Avoid claiming one universal schedule for all gold prices: local physical gold souks (e.g. in Riyadh, Dubai, Cairo) operate on domestic retail hours and Saturday trading schedules that differ substantially from international wholesale OTC spot markets.
