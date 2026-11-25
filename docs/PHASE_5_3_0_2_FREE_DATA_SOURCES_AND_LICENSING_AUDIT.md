# PHASE 5.3.0.2 — Free Gold & FX Data Sources Discovery and Commercial Licensing Audit

**Date:** 2026-11-25  
**Branch:** `master` (Baseline commit: `40aa92c`)  
**Target Market:** Pan-Arab Arabic-first RTL Platform (14+ Arab currencies: `SAR, AED, KWD, QAR, BHD, OMR, JOD, EGP, MAD, TND, DZD, IQD, LBP, LYD`)  
**Research Policy:** Official pricing pages, documentation, and legal terms/EULA only. Zero live API calls, zero credentials, zero code edits, zero scraping.  
**Final Decision:** **B. PARTIALLY FREE STACK** *(FX and monthly historical benchmarks are verified free & commercially usable; live/intraday `XAU/USD` spot requires a paid plan + written confirmation)*

---

## 1. Executive Summary

An exhaustive audit of free gold APIs, free FX APIs, and official public datasets confirms:
1. **FX Rates (`$0/month` Verified):** **Frankfurter v2** (`api.frankfurter.dev/v2`, MIT license) and **ExchangeRate-API Open Access** (`open.er-api.com`, with HTML attribution) both **explicitly permit commercial use**, support caching/storage, and cover **all 14 Arab currencies** at `$0/month`.
2. **Official Commodity Datasets (`$0/month` Historical Only):** **World Bank "Pink Sheet"** (`CC BY 4.0`) permits commercial use and permanent database storage with attribution, but provides **monthly historical averages only** — never live or daily spot prices.
3. **Live/Intraday Gold Spot (`$0/month` NOT Viable):** Every free gold API tier either **explicitly prohibits commercial/public use** (Metals-API, MetalpriceAPI, Twelve Data, Finnhub, FMP, GoldPriceZ, LBMA) or **restricts free quotas to 100–150 req/month** (Metals.dev daily close, GoldAPI evaluation), which cannot sustain even 60-minute polling (`720 req/month`).
4. **Cheapest Legally Sustainable Combination:** **Partially Free Hybrid** — Paid Gold (`Metals-API Bronze` at `$33.32/mo` annual / `$39.99/mo` monthly) + Free Primary FX (`Frankfurter v2` at `$0/mo`) + Free Backup FX (`ExchangeRate-API Open Access` at `$0/mo`) + Free Monthly Historical Benchmark (`World Bank Pink Sheet` at `$0/mo`) = **`$33.32/mo` (annual) or `$39.99/mo` (monthly)** (plus optional `$5/mo` backup gold via `MetalpriceAPI Essential`).

---

## 2. Investigated Providers & Official Source Evidence

### 2.1 Free Gold Data Sources

| Provider | Official URL & Docs | Free Quota & Cadence | Gold Instruments & History | Commercial & Public Display | Caching & DB Storage | Attribution & Key Restrictions (Official Evidence) |
|---|---|---|---|---|---|---|
| **GoldAPI.io** | `https://www.goldapi.io/` &bull; `/terms` | 150 shared req/mo; real-time REST | `XAU/USD` + 72 currencies; historical (`PLAN_DEPENDENT`) | `UNVERIFIED` on Free (evaluation tier; Pro `$99/mo` for production) | Caching `VERIFIED_ALLOWED`; DB `UNVERIFIED` | No API key sharing; no competing product; no independent API access |
| **Metals-API** | `https://metals-api.com/` &bull; `/pricing` | 50 **one-time** calls (no monthly refill) | `XAU` + 150+ currencies; historical | **`VERIFIED_PROHIBITED`** (*"cannot be used for any commercial or public use... personal use and testing use only"*) | `VERIFIED_ALLOWED` (paid) | Strict anti-competing-API/database clause in Klazify Inc. EULA |
| **MetalpriceAPI** | `https://metalpriceapi.com/` &bull; `/pricing` | 100 req/mo; daily snapshots | `XAU` + 150+ currencies; historical | **`VERIFIED_PROHIBITED`** (*"strictly limited to personal exploration... must not be used for any commercial activities"*) | `PLAN_DEPENDENT` | Operated by Lyker Labs LLC; paid plan required for commercial sites |
| **Metals.dev** | `https://metals.dev/` | 100 req/mo; **daily close** on Free | `XAU` + 170+ currencies; 5+ yr history | `UNVERIFIED` (eval/testing; paid starts `$1.79/mo` 2k req, 60s) | `UNVERIFIED` | No competing raw feed/API; 100 req/mo insufficient for intraday polling |
| **GoldPriceZ** | `https://goldpricez.com/` | 30–60 req/hr (~44.6k/mo) w/ site URL reg. | `XAU` + 150+ currencies + karats | **`VERIFIED_PROHIBITED`** for bulk commercial exploitation without written license | **`VERIFIED_PROHIBITED`** (*"prohibited from... storing market data... in bulk form for commercial exploitation"*) | Mandatory attribution; "personal or internal business purposes" without separate commercial license |
| **Twelve Data** | `https://twelvedata.com/` | Free Basic (personal/internal) | `XAU/USD`; historical | **`VERIFIED_PROHIBITED`** on Free–Ultra (*"strictly for personal or internal use"*) | Derived only (paid Business+) | Requires Venture/Enterprise + mandatory dofollow attribution link |
| **Finnhub** | `https://finnhub.io/` | Free tier (Personal Use only) | Forex / `XAU` | **`VERIFIED_PROHIBITED`** on Free & `$49–$199` tiers (*"Personal Use only"*) | `VERIFIED_PROHIBITED` (commercial) | Requires custom Enterprise agreement for commercial display |
| **FMP** | `https://financialmodelingprep.com/` | Free Starter (Personal Use only) | `XAUUSD`; historical | **`VERIFIED_PROHIBITED`** on `$0–$139` tiers (*"requires a specific Data Display and Licensing Agreement"*) | `VERIFIED_PROHIBITED` (commercial) | Requires Enterprise Data Display Agreement |
| **Marketstack** | `https://marketstack.com/` | 100 req/mo (EOD stocks only) | `/v2/commodities` (`Professional $43.99+` only) | **`VERIFIED_PROHIBITED`** for commodities on Free | `PLAN_DEPENDENT` | Commodities unlocked only on paid Professional/Business plans |
| **World Bank Pink Sheet** | `https://www.worldbank.org/en/research/commodity-markets` | Unlimited public download; **Monthly** | Monthly gold average (`USD/toz`) | **`VERIFIED_ALLOWED`** (**CC BY 4.0**) | **`VERIFIED_ALLOWED`** | Attribution to World Bank required; **monthly averages only, NOT live** |
| **LBMA Public** | `https://www.lbma.org.uk/` | Daily delayed auction table | LBMA Gold Price (`USD/GBP/EUR`) | **`VERIFIED_PROHIBITED`** without IBA license | **`VERIFIED_PROHIBITED`** | Proprietary benchmark administered by ICE Benchmark Administration (`iba-licensing@ice.com`) |

---

### 2.2 Free FX Data Sources & 14-Currency Coverage Matrix

| Currency | Frankfurter v2 (`api.frankfurter.dev/v2`) | ExchangeRate-API Open Access (`open.er-api.com`) | Open Exchange Rates Free (`1k req/mo`) | ECB Direct (`ecb.europa.eu`) |
|---|:---:|:---:|:---:|:---:|
| **Commercial Use** | **`VERIFIED_ALLOWED`** (MIT) | **`VERIFIED_ALLOWED`** (w/ HTML link) | **`VERIFIED_PROHIBITED`** (personal/OSS only) | `VERIFIED_ALLOWED` (ECB stats) |
| **DB Storage & Caching** | **`VERIFIED_ALLOWED`** (explicit) | `VERIFIED_ALLOWED` (24h cache advised) | `PLAN_DEPENDENT` | `VERIFIED_ALLOWED` |
| **Update Frequency** | Daily (112+ central banks) | Every 24 hours | Hourly (USD base locked) | Daily (CET working days) |
| `SAR` (Saudi Riyal) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `AED` (UAE Dirham) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `KWD` (Kuwaiti Dinar) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `QAR` (Qatari Riyal) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `BHD` (Bahraini Dinar) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `OMR` (Omani Rial) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `JOD` (Jordanian Dinar) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `EGP` (Egyptian Pound) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `MAD` (Moroccan Dirham) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `TND` (Tunisian Dinar) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `DZD` (Algerian Dinar) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `IQD` (Iraqi Dinar) | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |
| `LBP` (Lebanese Pound) | ✅ Yes | ✅ Yes *(official rate caveat)* | ✅ Yes | ❌ No |
| `LYD` (Libyan Dinar) | ✅ Yes | ✅ Yes *(official rate caveat)* | ✅ Yes | ❌ No |

> [!WARNING]
> **Exchange Controls & Parallel Market Caveat:** Both Frankfurter v2 and ExchangeRate-API report **official central-bank / reference exchange rates**. For currencies with official vs parallel market spreads (notably `LYD`, `LBP`, `IQD`, `DZD`, `EGP`), reference rates must be explicitly labeled as indicative central-bank FX rates, never guaranteed street/exchange-bureau rates.

---

## 3. Commercial Licensing Matrix (Free Tiers)

Classifications: `VERIFIED_ALLOWED` | `VERIFIED_PROHIBITED` | `PLAN_DEPENDENT` | `UNVERIFIED`

| # | Licensing Requirement | Frankfurter v2 (FX) | ExchangeRate-API Open (FX) | World Bank Pink Sheet (Monthly Gold) | GoldAPI Free (150/mo) | Metals-API Free (50) | MetalpriceAPI Free (100) | Metals.dev Free (100) | GoldPriceZ Free |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Commercial Arabic website public display | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` |
| 2 | Ad revenue allowed | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `UNVERIFIED` |
| 3 | Affiliate links allowed | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `UNVERIFIED` |
| 4 | Derived gram prices | N/A (FX) | N/A (FX) | `VERIFIED_ALLOWED` (monthly) | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `UNVERIFIED` |
| 5 | Derived 24K/22K/21K/18K | N/A (FX) | N/A (FX) | `VERIFIED_ALLOWED` (monthly) | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `UNVERIFIED` |
| 6 | Convert to Arab currencies | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `UNVERIFIED` |
| 7 | Redis caching | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `UNVERIFIED` |
| 8 | PostgreSQL storage | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` |
| 9 | Historical charts | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_ALLOWED` (monthly) | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `UNVERIFIED` |
| 10 | Internal BFF endpoints | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` |
| 11 | Public API redistribution | `VERIFIED_ALLOWED` (MIT) | `VERIFIED_PROHIBITED` | `VERIFIED_ALLOWED` (CC BY) | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` |
| 12 | Attribution required | Optional (MIT) | **YES** (HTML link) | **YES** (CC BY 4.0) | Preserve notices | N/A | N/A | `UNVERIFIED` | **YES** |
| 13 | Post-termination data retention | `VERIFIED_ALLOWED` | `UNVERIFIED` | `VERIFIED_ALLOWED` | `UNVERIFIED` | N/A | N/A | `UNVERIFIED` | `VERIFIED_PROHIBITED` |
| 14 | Competing service restriction | None (MIT) | Prohibited | None (CC BY 4.0) | Prohibited | Prohibited | Prohibited | Prohibited | Prohibited |

---

## 4. Free-Tier Request Budget & Feasibility (30-Day Month)

Under scheduled server-side ingestion + Redis caching + PostgreSQL snapshots, **visitor count (`1,000` vs `10,000` vs `100,000` visitors/day) does NOT multiply upstream API calls** — all visitors read from Redis / Next.js ISR, and all 14 Arab currencies + all karats are derived from **1 `XAU/USD` call + 1 FX table call**.

### 4.1 Gold Polling Budget (Single `XAU/USD` Endpoint)

| Gold Polling Interval | Base Requests / Month | Reserve (+10% Retries/Health/Manual) | Total Monthly Budget | Fits Free Tiers (50–150/mo)? |
|---|---:|---:|---:|:---:|
| 5 minutes | 8,640 | +864 | **9,504** | ❌ No |
| 10 minutes | 4,320 | +432 | **4,752** | ❌ No |
| 15 minutes | 2,880 | +288 | **3,168** | ❌ No |
| 30 minutes | 1,440 | +144 | **1,584** | ❌ No |
| 60 minutes | 720 | +72 | **792** | ❌ No |

### 4.2 FX Polling Budget (Single `USD` Base &rarr; All 14 Arab Currencies)

| FX Polling Interval | Base Requests / Month | Reserve (+10%) | Total Monthly Budget | Fits Frankfurter v2 / Open ER-API? |
|---|---:|---:|---:|:---:|
| Hourly (60 min) | 720 | +72 | **792** | ✅ Yes (Frankfurter v2) |
| Every 6 hours | 120 | +12 | **132** | ✅ Yes (Frankfurter v2 & Open ER-API) |
| Daily (24 hours) | 30 | +3 | **33** | ✅ Yes (Matches daily central-bank cadence) |

*Note: Backup gold providers with 100–150 req/mo free caps cannot match 5–15 min polling and cannot be used commercially on free tiers.*

---

## 5. Recommended Partially-Free Architecture & Cost

```text
[Paid Primary Gold: Metals-API Bronze ($33.32/mo eff.)]       [Free Primary FX: Frankfurter v2 ($0/mo)]
                         │                                                     │
             Scheduled Ingestion (10 min)                          Scheduled Ingestion (6–24h)
                         │                                                     │
                         ▼                                                     ▼
           Validation & Quality Engine ◄── Backup FX: ExchangeRate-API Open ($0/mo, w/ link)
                         │
                         ▼
         Pricing Engine (XAU/USD -> Gram -> 24K/22K/21K/18K -> 14 Arab Currencies)
                         │
            ┌────────────┴────────────┐
            ▼                         ▼
       Redis Cache           PostgreSQL Historical Snapshots
            │                         │
            └────────────┬────────────┘
                         ▼
         BFF API (/api/prices/*) -> Arabic RTL Website
   (Strict status: LIVE | DELAYED | STALE | MARKET_CLOSED | UNAVAILABLE | SIMULATED)
```

| Component | Recommended Source | Monthly Cost | Status |
|---|---|---:|---|
| **Primary Gold (`XAU/USD`)** | **Metals-API (Bronze)** *(5,000 calls/mo, 10-min)* | **`$33.32/mo`** *(annual)* / `$39.99/mo` | Paid required for commercial live display |
| **Primary Arab FX (14 currencies)** | **Frankfurter v2** (`api.frankfurter.dev/v2`) | **`$0.00/mo`** | `VERIFIED_ALLOWED` (MIT, commercial + DB storage) |
| **Backup Arab FX** | **ExchangeRate-API Open Access** | **`$0.00/mo`** | `VERIFIED_ALLOWED` (with HTML attribution link) |
| **Monthly Historical Benchmark** | **World Bank Pink Sheet** | **`$0.00/mo`** | `VERIFIED_ALLOWED` (CC BY 4.0, monthly avg only) |
| **Optional Backup Gold** | **MetalpriceAPI (Essential)** *(1,000 calls/mo)* | `$5.00/mo` *(annual)* | Optional anomaly verification |
| **Minimum Legally Sustainable Total** | **Metals-API Bronze + Free FX Stack** | **`$33.32/mo`** *(or `$38.32/mo` w/ backup gold)* | Down from `$99/mo` baseline (-66%) |

---

## 6. Providers Requiring Written Licensing Confirmation

Before purchasing or integrating:
1. **Metals-API:** Confirm BFF `/api/prices/*` usage, Pan-Arab commercial display, post-cancellation DB retention, and exact UI attribution.
2. **Metals.dev** *(if evaluated as a `$1.79–$39.99/mo` alternative)*: Obtain written Terms of Service confirmation for commercial website display and PostgreSQL historical storage.
3. **GoldPriceZ** *(only if ever reconsidered)*: Explicit written commercial license waiving bulk/commercial exploitation restrictions.

---

## 7. Final Decision

**B. PARTIALLY FREE STACK**

- **Verified Free & Commercially Usable:** **Frankfurter v2** (`$0/mo`, all 14 Arab currencies, MIT commercial + DB storage), **ExchangeRate-API Open Access** (`$0/mo`, all 14 Arab currencies, commercial use with attribution link), and **World Bank Pink Sheet** (`$0/mo`, `CC BY 4.0`, monthly historical commodity averages only).
- **Cannot Be Free Legally/Technically:** **Live/intraday `XAU/USD` spot gold feed** requires a paid commercial subscription (cheapest verified candidate: **Metals-API Bronze at `$33.32/mo` annual / `$39.99/mo` monthly**), saving **~66%** vs the original `$99/mo` GoldAPI Pro baseline.

**STOPPED.** No source code, database schemas, provider adapters, or Git state were modified. Awaiting user review and explicit approval.
