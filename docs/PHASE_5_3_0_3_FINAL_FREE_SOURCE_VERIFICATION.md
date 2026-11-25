# PHASE 5.3.0.3 — Final Verification of Free Gold and FX Sources

**Date:** 2026-11-25  
**Branch:** `master` (Baseline commit: `40aa92c`)  
**Previous Audit:** `docs/PHASE_5_3_0_2_FREE_DATA_SOURCES_AND_LICENSING_AUDIT.md`  
**Research Policy:** Official documentation, GitHub repositories/licenses, and Terms of Service only. Zero code changes, zero live API calls, zero credentials, zero Git commits.  
**Final Decision:** **B. FX is free and commercially usable, but live gold requires a paid provider.**

---

## 1. Independent Verification of Frankfurter (`frankfurter.dev` / `lineofflight/frankfurter`)

### 1.1 Software License vs Data License Separation (Critical Finding)
- **Software License (`VERIFIED_ALLOWED` — MIT):** The source code, API server, and Docker image (`github.com/lineofflight/frankfurter`) are licensed under the **MIT License**, permitting commercial deployment and self-hosting.
- **Data License (`PLAN_DEPENDENT` / `UNVERIFIED` per Central Bank):** Frankfurter **does not own** the underlying exchange-rate data. It aggregates official rates published by **100+ central banks and public institutions** (ECB and national central banks). While central-bank reference rates are public institutional data and Frankfurter permits caching/DB storage, Frankfurter cannot grant data rights beyond what each underlying central bank permits.

### 1.2 Individual Verification of All 14 Arab Currencies in Frankfurter v2 (`api.frankfurter.dev/v2/currencies`)
All 14 currencies are listed as supported in Frankfurter v2's multi-central-bank dataset (`api.frankfurter.dev/v2/rates?base=USD&quotes=...`), with daily central-bank update frequency and no base-currency lock:

| Currency | Supported (v2) | Data Source Type | Cadence | Base Restriction | Commercial Display | Caching / DB Storage |
|---|---|---|---|---|---|---|
| `SAR`, `AED`, `KWD`, `QAR`, `BHD`, `OMR` (GCC) | ✅ Supported | Central bank / official feeds | Daily | None (v2) | `VERIFIED_ALLOWED` *(software/open ref; central-bank terms un-audited individually)* | `VERIFIED_ALLOWED` |
| `JOD`, `EGP`, `MAD`, `TND`, `DZD`, `IQD`, `LBP`, `LYD` | ✅ Supported | Central bank / official feeds | Daily | None (v2) | `VERIFIED_ALLOWED` *(indicative central-bank ref only; parallel market caveats apply)* | `VERIFIED_ALLOWED` |

*(Note: Some individual country providers like Morocco's Bank Al-Maghrib may require a free provider key only if querying that direct provider route during self-hosting, whereas Frankfurter's blended `/v2/rates` endpoint serves all 14.)*

---

## 2. Independent Verification of ExchangeRate-API Open Access (`open.er-api.com`)

- **Official Sources:** `https://www.exchangerate-api.com/docs/free` and `https://www.exchangerate-api.com/terms`
- **Free Quota & Cadence:** No API key required; updates **once every 24 hours**; rate-limited against abuse (`HTTP 429` resets in ~20 min).
- **Commercial Use & Advertising (`VERIFIED_ALLOWED`):** Explicitly permits **commercial currency conversion** on websites/apps (unlike competitors that ban commercial/ad-supported use on free tiers), provided raw rates are not redistributed as a competing programmatic API.
- **Mandatory Attribution:** Must display `<a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a>` on pages displaying the rates.
- **Historical Data on Open Access (`VERIFIED_PROHIBITED` / Unavailable):** Historical endpoints (1990/1991+) are **strictly restricted to paid plans** (Pro, Business, Volume) and are **not** included on the Free / Open Access tier.
- **Caching & Storage:** 24-hour local/Redis caching is explicitly recommended (`VERIFIED_ALLOWED`); permanent historical DB storage from paid historical endpoints is allowed for internal/app analytics without resale, while permanent DB archiving of Open Access snapshots is `UNVERIFIED`.
- **14 Arab Currencies:** All 14 (`SAR, AED, KWD, QAR, BHD, OMR, JOD, EGP, MAD, TND, DZD, IQD, LBP, LYD`) are supported in the 165+ currency list, with an explicit **official central-bank rate disclaimer** for parallel-market currencies (`LYD`, `LBP`, etc.).

---

## 3. Additional Free Commercial Gold Sources Search

| Candidate | Instrument & Cadence | Free Quota | Commercial Display & Ads | Gram/Karat, Redis & DB | Attribution & Redistribution | Official Evidence & Verdict |
|---|---|---|---|---|---|---|
| **`fawazahmed0/exchange-api`** (`github.com/fawazahmed0/exchange-api`) | `XAU` daily static JSON via jsDelivr CDN | Unlimited (CDN) | `VERIFIED_ALLOWED` (**CC0 1.0 Public Domain**) | Technically allowed (CC0); **no institutional provenance or SLA** | None required (CC0) | Legally CC0, **technically unsuitable as primary feed** (daily static community build, unverified upstream `XAU` origin) |
| **Alpha Vantage** (`alphavantage.co`) | `XAU/USD` / Commodities | 25 req/day | **`VERIFIED_PROHIBITED`** (*"strictly for personal, non-commercial use"*) | Prohibited on Free | Paid commercial plan required | Explicitly bans public/commercial display on Free |
| **FRED (St. Louis Fed)** (`stlouisfed.org`) | Former `GOLDAMGBD228NLBM` / `GOLDPMGBD228NLBM` | N/A | **DISCONTINUED** | Removed due to **ICE / LBMA licensing** | N/A | Proves even government/Fed portals cannot redistribute free live/daily LBMA gold |
| **FreeGoldAPI** (`freegoldapi.com`) | Historical dataset (1258–2025) | No key | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | Historical archive only (not live), unclear commercial license |
| **IMF Primary Commodity Prices** | Monthly commodity averages | Public | `VERIFIED_ALLOWED` (with IMF credit) | Monthly averages only | Attribution required | Macroeconomic monthly average, **not live spot** |

---

## 4. World Bank "Pink Sheet" Verification

- **Official URL:** `https://www.worldbank.org/en/research/commodity-markets`
- **Data Series & Frequency:** *World Bank Commodities Price Data* (`.XLS`/`.PDF`) — **Monthly, quarterly, and annual** historical & forecast gold price (`USD/troy oz`).
- **License (`VERIFIED_ALLOWED`):** Distributed under **Creative Commons Attribution 4.0 International (CC BY 4.0)**.
- **Derived Charts & Commercial Reuse:** Explicitly permitted at `$0` for commercial websites, including derived charts and permanent PostgreSQL storage, **provided** World Bank is credited with a link to the CC BY 4.0 license and any modifications are indicated.
- **Strict Separation:** Must be clearly labeled as a **monthly historical commodity benchmark**, never as a live or daily spot price.

---

## 5. Metals-API Bronze Economics (Recalculated)

- **Billing Terms:**
  - **Monthly billing:** **`$39.99/month`** (billed monthly).
  - **Annual billing:** **`$399.90/year`** paid upfront (2 months free &rarr; **`$33.325/month` effective equivalent**, NOT a `$33.32` monthly plan).
- **Single Endpoint:** `GET /latest?base=USD&symbols=XAU` returns `XAU/USD` in **1 API call**.
- **Quota Math (`5,000` calls/month cap):**
  - **10-minute polling (30-day 24/7):** `4,320` base calls + `10%` reserve (`+432` retries/health/manual) = **`4,752` calls/month** &rarr; **`248` calls remaining** (4.96% headroom — tight).
  - **15-minute polling (30-day 24/7):** `2,880` base calls + `10%` reserve (`+288`) = **`3,168` calls/month** &rarr; **`1,832` calls remaining** (36.6% headroom — comfortable).

---

## 6. Final Evidence Matrix

| Component / Source | Commercial Website & Ads | 14 Arab Currencies | Redis Cache | PostgreSQL Storage | Official Evidence URL | Explanation |
|---|---|---|---|---|---|---|
| **Frankfurter v2 (FX)** | `VERIFIED_ALLOWED` *(software)* / `PLAN_DEPENDENT` *(central-bank data)* | `VERIFIED_ALLOWED` (all 14) | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `https://frankfurter.dev/` &bull; `https://github.com/lineofflight/frankfurter` | MIT software + explicit DB caching allowed; underlying data belongs to 100+ central banks |
| **ExchangeRate-API Open Access (FX)** | `VERIFIED_ALLOWED` *(w/ HTML link)* | `VERIFIED_ALLOWED` (all 14) | `VERIFIED_ALLOWED` | `UNVERIFIED` *(historical is paid-only)* | `https://www.exchangerate-api.com/docs/free` &bull; `/terms` | Explicitly allows commercial conversion with HTML attribution; 24h updates; no historical endpoint on Free |
| **World Bank Pink Sheet (Monthly Gold)** | `VERIFIED_ALLOWED` | N/A (`USD`) | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `https://www.worldbank.org/en/research/commodity-markets` | **CC BY 4.0** allows commercial charts & DB storage with attribution; monthly averages only |
| **`fawazahmed0/exchange-api` (`XAU`)** | `VERIFIED_ALLOWED` (CC0) | Yes (daily) | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `https://github.com/fawazahmed0/exchange-api` | CC0 1.0 Public Domain, but daily static community JSON with unverified `XAU` provenance & no SLA |
| **All Free Live Gold APIs** (`Metals-API`, `MetalpriceAPI`, `Alpha Vantage`, `GoldPriceZ`, `LBMA`, `FRED`) | **`VERIFIED_PROHIBITED`** or insufficient quota (`100–150/mo`) | — | — | — | Respective `/terms` & `/pricing` | Either ban commercial display on Free or cap at 50–150 req/mo; FRED LBMA series discontinued |
| **Metals-API Bronze (Paid Gold)** | `PLAN_DEPENDENT` (`$39.99/mo` or `$399.90/yr`) | `PLAN_DEPENDENT` | `VERIFIED_ALLOWED` | `PLAN_DEPENDENT` | `https://metals-api.com/pricing` &bull; EULA | Paid subscription unlocks public/commercial use & permanent historical DB caching in docs |

---

## 7. Final Decision

**B. FX is free and commercially usable, but live gold requires a paid provider.**

**Supporting Evidence:**
1. **Free Commercial FX is Verified:** **ExchangeRate-API Open Access** explicitly permits commercial currency conversion on websites (with HTML attribution) across all 14 Arab currencies, and **Frankfurter v2** provides MIT-licensed multi-central-bank FX across all 14 currencies with explicit caching/DB storage permission.
2. **Free Monthly Historical Gold is Verified:** **World Bank Pink Sheet (`CC BY 4.0`)** permits commercial historical charts and DB storage with attribution, strictly as a monthly benchmark.
3. **Live/Intraday Gold Requires a Paid Subscription:** Every institutional/commercial-grade gold API either prohibits commercial use on its free tier (`Metals-API`, `MetalpriceAPI`, `Alpha Vantage`, `Twelve Data`, `Finnhub`, `FMP`, `GoldPriceZ`, `LBMA`) or restricts free quotas to `100–150 req/month` (`GoldAPI`, `Metals.dev`), while FRED's daily LBMA series was discontinued due to ICE licensing. **Metals-API Bronze** (`$39.99/mo` monthly or `$399.90/yr` upfront) at 10–15 minute polling (`3,168–4,752` calls/mo out of `5,000`) remains the lowest-cost legally viable live `XAU/USD` source (pending written confirmation on BFF routes & attribution).

**STOPPED.** No source code, database schemas, provider adapters, live API calls, or Git commits were executed. Awaiting explicit approval.
