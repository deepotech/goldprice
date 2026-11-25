# PHASE 5.3.0.4 — Final Cost Optimization & Free Gold Alternatives Report

**Date:** 2026-11-25  
**Branch:** `master` (HEAD: `40aa92c`)  
**Scope:** Lowest-cost legally usable `XAU/USD` source for Pan-Arab Arabic-first Gold Price Platform (14+ Arab currencies)  
**Research Policy:** Official pricing, docs, and Terms of Service only. Zero source code edits, zero live API calls, zero credentials, zero subscriptions purchased.

---

## 1. Executive Summary

Following the baseline audits (`PHASE_5_3_0_2`, `PHASE_5_3_0_3`, `GOLDAPI_VERIFICATION.md`, `BACKUP_PROVIDER_VERIFICATION.md`), this optimization pass evaluated newly discovered free and sub-`$20/month` `XAU/USD` options:

1. **New Discovery — `gold-api.com` (distinct from `goldapi.io`):** Offers `$0/mo` (unlimited real-time `XAU`, 10 req/hr historical) and `$10/mo` Pro (unlimited real-time + historical) with explicit permission for commercial embedding. However, **upstream `XAU` provenance, PostgreSQL permanent storage, and SLA are unverified**, so it is classified **`APPROVED WITH CONDITIONS`** (usable as a secondary/experimental feed or primary **only after** written provenance/DB confirmation), **not** an unconditional `APPROVED`.
2. **Unauthorized / Unsuitable Feeds Excluded:** **Swissquote** and **Kitco** public endpoints (`NOT SUITABLE` — Terms of Use prohibit scraping/repackaging public charts), **Alpha Vantage Free** (`NOT SUITABLE` — personal/non-commercial only), **FRED LBMA** (discontinued due to ICE licensing).
3. **Best Verified Sub-`$20/mo` Paid Option (Monthly Billing):** **Metals-API Copper (`$19.99/mo`, 2,500 calls/mo)** supports **30-minute polling (`1,584` calls/mo w/ 10% reserve)** with explicit paid commercial display rights and documented historical DB storage. **MetalpriceAPI Basic (`$12/mo` annual; monthly billing `UNVERIFIED`)** offers 10,000 calls/mo at 10-min updates if annual billing is acceptable.
4. **FX Strategy (`$0/mo` Separate Decision):** **ExchangeRate-API Open Access** (`VERIFIED_ALLOWED` commercial w/ HTML link) + **Frankfurter v2** (MIT software + all 14 Arab currencies, `$0/mo`).

---

## 2. Newly Discovered Sources & Official Evidence

| Source | Official URLs | Findings & Official Evidence |
|---|---|---|
| **Gold-API** *(note: `gold-api.com`, NOT `goldapi.io`)* | `https://gold-api.com/` &bull; `/docs` &bull; `/terms` | Free (`$0/mo`, unlimited real-time `XAU`, 10 req/hr OHLC/history) & Pro (`$10/mo`, unlimited history). Explicitly permits commercial embedding; CORS enabled; in-memory cached. Upstream `XAU` provider/LBMA terms & DB archiving not explicitly detailed. |
| **Swissquote** | `https://www.swissquote.com/` &bull; `swissquote.ch` | Trading platforms & personal web widgets only; Terms prohibit scraping/redistributing public chart JSON feeds without institutional agreement. |
| **Kitco** | `https://www.kitco.com/` | No free commercial JSON API; static embed widgets only; scraping violates Terms of Service. |
| **CurrencyFreaks** | `https://currencyfreaks.com/` | Permits displaying processed data to end-users for their personal use under compliant paid plans; no raw feed resale. |

---

## 3. Sub-`$20/Month` Paid Alternatives (Monthly Billing Focus)

| Provider & Plan | Monthly Billing | Annual Billing (Eff. /mo) | Quota | Update Cadence | Commercial Display & Storage | Key Limitations / Hidden Risks |
|---|---|---|---|---|---|---|
| **Gold-API (`gold-api.com`) Pro** | **`$10.00/mo`** | — | Unlimited real-time + history | Real-time (in-memory) | Commercial embedding allowed; DB storage `UNVERIFIED` | Upstream `XAU` provenance & SLA undisclosed; playful informal ToS clause |
| **Metals.dev Paid Starter** | **`$1.79/mo`** | — | 2,000 req/mo | Up to 60s | Paid publishing allowed; DB storage `UNVERIFIED` | 2,000 req/mo cannot support 15-min polling (`3,168` needed); fits 30–60 min |
| **MetalpriceAPI Essential** | `~$7.00/mo` | `$5.00/mo` (`$60/yr`) | 1,000 req/mo | 30-minute | Paid commercial use allowed; DB `PLAN_DEPENDENT` | 1,000 req/mo fits **hourly polling (`792`) only**, not 30-min (`1,584`) |
| **MetalpriceAPI Basic** | `UNVERIFIED` *(~$14–$15 est.)* | `$12.00/mo` (`$144/yr`) | 10,000 req/mo | 10-minute | Paid commercial use allowed | Requires annual billing (`$144` upfront) for `$12/mo` rate |
| **Metals-API Copper** | **`$19.99/mo`** | `$16.66/mo` (`$199.90/yr`) | 2,500 req/mo | 10-minute | Paid commercial/public display allowed; DB storage in docs | Fits **30-min (`1,584`) or 60-min (`792`)** polling; 10-min (`4,752`) exceeds quota |

---

## 4. Realistic Monthly Request Budgets (30-Day Month + 10% Reserve)

Assuming **one centralized server-side ingestion process** + Redis cache (0 upstream calls per visitor):

| Polling Interval | Base Calls/mo | +10% Safety Reserve | Total Budget | `gold-api.com` Free (Unlim.) | Metals-API Copper (2,500) | Metals.dev `$1.79` (2,000) | MetalpriceAPI Ess. (1,000) | MetalpriceAPI Basic (10,000) |
|---|---:|---:|---:|:---:|:---:|:---:|:---:|:---:|
| **15 minutes** | 2,880 | +288 | **3,168** | ✅ Fits | ❌ Exceeds | ❌ Exceeds | ❌ Exceeds | ✅ Fits |
| **30 minutes** | 1,440 | +144 | **1,584** | ✅ Fits | ✅ Fits (916 left) | ✅ Fits (416 left) | ❌ Exceeds | ✅ Fits |
| **Hourly (60m)** | 720 | +72 | **792** | ✅ Fits | ✅ Fits (1,708 left) | ✅ Fits (1,208 left) | ✅ Fits (208 left) | ✅ Fits |
| **Daily (24h)** | 30 | +3 | **33** | ✅ Fits | ✅ Fits | ✅ Fits | ✅ Fits | ✅ Fits |

---

## 5. FX Strategy Reassessment (Kept Separate from Gold)

- **ExchangeRate-API Open Access (`$0/mo`):** Commercial use on ad-supported/public websites is **`APPROVED WITH CONDITIONS`** (mandatory HTML link `<a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a>`, 24h updates, no historical endpoint on Free, official central-bank rate caveats for `LYD`/`LBP`).
- **Frankfurter v2 (`$0/mo`):** MIT software + all 14 Arab currencies + explicit DB caching; underlying central-bank data rights remain `UNVERIFIED` per individual Arab central bank (low practical risk for indicative reference FX, **`APPROVED WITH CONDITIONS`**).

---

## 6. Final Decision Matrix

| Provider | Monthly Cost | Update Frequency | Commercial Display | Storage | Attribution | Quota | Verdict |
|---|---|---|---|---|---|---|---|
| **Metals-API (Copper)** | `$19.99/mo` (`$16.66` eff./yr) | 10-minute | `PLAN_DEPENDENT` (Paid allowed) | `PLAN_DEPENDENT` (Docs allow DB) | `UNVERIFIED` | 2,500/mo (30m/60m OK) | **`APPROVED WITH CONDITIONS`** |
| **MetalpriceAPI (Basic)** | `UNVERIFIED` (`$12/mo` eff./yr) | 10-minute | `PLAN_DEPENDENT` (Paid allowed) | `PLAN_DEPENDENT` | `UNVERIFIED` | 10,000/mo (10m/15m OK) | **`APPROVED WITH CONDITIONS`** |
| **Gold-API (`gold-api.com`)** | `$0` (Free) / `$10/mo` (Pro) | Real-time | `VERIFIED_ALLOWED` (in ToS) | `UNVERIFIED` (DB) | None stated | Unlimited RT | **`UNVERIFIED`** *(needs provenance & DB confirmation)* |
| **Metals.dev (Starter)** | `$1.79/mo` | Up to 60s | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | 2,000/mo (30m/60m OK) | **`UNVERIFIED`** *(needs written commercial/DB confirmation)* |
| **`fawazahmed0/exchange-api`** | `$0/mo` | Daily | `VERIFIED_ALLOWED` (CC0) | `VERIFIED_ALLOWED` (CC0) | None | Unlimited (CDN) | **`NOT SUITABLE`** *(unverified `XAU` provenance, daily only, no SLA)* |
| **Swissquote / Kitco / Alpha Vantage Free** | `$0/mo` | Real-time/Daily | **`VERIFIED_PROHIBITED`** | **`VERIFIED_PROHIBITED`** | — | — | **`NOT SUITABLE`** |
| **World Bank Pink Sheet** | `$0/mo` | Monthly | `VERIFIED_ALLOWED` (CC BY 4.0) | `VERIFIED_ALLOWED` | Required (CC BY 4.0) | Unlimited | **`APPROVED WITH CONDITIONS`** *(monthly historical benchmark ONLY)* |
| **ExchangeRate-API Open (FX)** | `$0/mo` | 24 hours | `VERIFIED_ALLOWED` | 24h Cache OK; DB `UNVERIFIED` | **Required** (HTML link) | Rate-limited | **`APPROVED WITH CONDITIONS`** *(FX only)* |
| **Frankfurter v2 (FX)** | `$0/mo` | Daily | MIT code; data `UNVERIFIED` per CB | `VERIFIED_ALLOWED` | Optional | Keyless | **`APPROVED WITH CONDITIONS`** *(FX only)* |

---

## 7. Recommended Provider Strategy & Go / No-Go

- **Cheapest Verified Legal Gold Strategy (Sub-`$20/mo`):**
  - **Primary Gold:** **Metals-API Copper (`$19.99/mo` monthly)** at **30-minute polling (`1,584` calls/mo)** — or **MetalpriceAPI Basic (`$144/yr` = `$12/mo` eff.)** at **15-minute polling (`3,168` calls/mo)** if annual billing is preferred.
  - **Optional Experimental/Cross-Check Only:** `gold-api.com` Free (`$0`) **only after** obtaining written confirmation of upstream `XAU` provenance and PostgreSQL storage rights.
  - **FX Stack (`$0/mo`):** **Frankfurter v2** + **ExchangeRate-API Open Access** (with HTML attribution link).
  - **Monthly Historical Benchmark (`$0/mo`):** **World Bank Pink Sheet** (`CC BY 4.0`, with attribution).
- **Remaining Legal & Technical Risks:**
  1. Written confirmation still needed on BFF `/api/prices/*` routes, Saudi/Pan-Arab display, post-cancellation DB retention, and exact attribution from the selected gold provider.
  2. `gold-api.com` upstream `XAU` provenance is undisclosed; do not rely on it as sole production source without verification.
  3. 30-minute gold polling means prices carry a `DELAYED` / `30-min` freshness cadence, which must be transparently labeled in the UI.
- **Explicit Go / No-Go Recommendation:**
  - **NO-GO for Production Live Launch today** (unresolved written confirmations & no paid subscription purchased).
  - **GO for Staging Provider Selection** once the user approves either **Metals-API Copper (`$19.99/mo`)** or **MetalpriceAPI Basic (`$144/yr`)** and sends the licensing confirmation email.
