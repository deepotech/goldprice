# PHASE 5.3.0.1 — Arabic Gold Market Expansion & Low-Cost Data Provider Research

**Date:** 2026-11-25  
**Branch:** `master` (HEAD: `40aa92c`)  
**Scope:** Pan-Arab Arabic-first RTL Gold Price Platform (14+ Arab markets)  
**Research Policy:** Official provider websites, pricing pages, documentation, and legal terms only. Zero live API requests, zero credentials, zero scraping.  
**Status:** **PHASE 5.3.0.1 PASSED** *(Research complete; written licensing confirmations required before purchasing or integrating)*

---

## 1. Executive Summary

Expanding the platform from a Saudi-only scope to a comprehensive **Pan-Arab Arabic-first RTL gold platform** changes our data architecture requirements:
1. **One `XAU/USD` spot feed + Arab FX rates** can serve all 14+ Arab markets mathematically (spot &rarr; gram &rarr; 24K/22K/21K/18K/14K &rarr; local currency), keeping upstream API volume constant (`~2,880–8,640 calls/month` at 5–15 min intervals) regardless of whether daily traffic is `1,000`, `10,000`, or `100,000` visitors/day.
2. **General stock-market APIs (Twelve Data, Finnhub, Financial Modeling Prep)** are **unsuitable for low-cost commercial display** because their `$0–$199/mo` self-serve tiers are restricted to personal/internal use and require custom Enterprise agreements.
3. **Low-cost dedicated metals + FX hybrid stacks** can reduce monthly provider costs from **`$99/mo` (GoldAPI Pro)** down to **`~$46.65–$56.99/mo`** (e.g., **Metals-API Bronze** + **ExchangeRate-API Pro** + **MetalpriceAPI Essential** backup), while supporting all 14 Arab currencies and dual-provider anomaly cross-checking.

---

## 2. Arab Market Scope & Pricing Transparency

Target currencies and markets:
- **GCC (USD-pegged / quasi-pegged):** Saudi Arabia (`SAR`), UAE (`AED`), Kuwait (`KWD`), Qatar (`QAR`), Bahrain (`BHD`), Oman (`OMR`)
- **Levant & North Africa:** Jordan (`JOD`), Egypt (`EGP`), Morocco (`MAD`), Tunisia (`TND`), Algeria (`DZD`), Iraq (`IQD`), Lebanon (`LBP`), Libya (`LYD`)

> [!IMPORTANT]
> Global `XAU/USD` converted via official central-bank FX rates yields an **indicative international spot equivalent**, NOT a guaranteed local street retail price. Local markets (notably `EGP`, `LBP`, `LYD`, `DZD`, `IQD`) may exhibit VAT, customs, dealer premiums, or parallel-market FX spreads. The platform must always label: (1) International Spot (`XAU/USD`), (2) Converted Indicative Price, (3) Estimated Gram/Karat Price, and (4) Tax/Making Charges separately.

---

## 3. Official Source Register (Accessed 2026-11-25)

| Candidate | Category | Official Website / Pricing / Terms URLs |
| :--- | :--- | :--- |
| **GoldAPI.io** | Dedicated Metals | `https://www.goldapi.io/` &bull; `https://www.goldapi.io/terms` |
| **Metals-API** | Dedicated Metals | `https://metals-api.com/` &bull; `https://metals-api.com/pricing` |
| **MetalpriceAPI** | Dedicated Metals | `https://metalpriceapi.com/` &bull; `https://metalpriceapi.com/pricing` |
| **Metals.dev** | Dedicated Metals | `https://metals.dev/` |
| **GoldPriceZ** | Dedicated Metals | `https://goldpricez.com/` |
| **Commodities-API** | Dedicated Commodities | `https://commodities-api.com/` |
| **Marketstack** | General Market | `https://marketstack.com/` |
| **Twelve Data** | General Market | `https://twelvedata.com/` |
| **Finnhub** | General Market | `https://finnhub.io/` |
| **Financial Modeling Prep** | General Market | `https://financialmodelingprep.com/` |
| **ExchangeRate-API** | Independent FX | `https://exchangerate-api.com/` |
| **Open Exchange Rates** | Independent FX | `https://openexchangerates.org/` |

---

## 4. Candidate Pricing & Technical Comparison (10 Gold + 2 FX)

| Provider | Cheapest Commercial Plan | Monthly Cost | Annual (Eff. /mo) | Free Tier | Commercial Quota | Update Cadence | XAU & Currencies | Historical Data |
|---|---|---:|---:|---|---|---|---|---|
| **GoldAPI.io** | Pro | `$99.00` | `UNVERIFIED` | 150 req/mo (eval) | **Unlimited REST** | Real-time REST | `XAU` + 72 currencies (`SAR`, etc.) | Yes (`PLAN_DEPENDENT`) |
| **Metals-API** | Copper / Bronze / Silver | `$19.99` / `$39.99` / `$79.99` | `$16.66` / `$33.32` / `$66.66` | 50 one-time (non-comm.) | 2.5k / 5k / 10k | 10-min (`Copper/Bronze`), 60s (`Silver+`) | `XAU` + 150+ currencies | Yes (long-term DB docs) |
| **MetalpriceAPI** | Essential | `~$7.00` | `~$5.00` | 100 req/mo (non-comm.) | 1,000 req/mo | 30-min (`Essential`), 10-min (`Basic`), 5-min (`Basic+`), 15s (`Biz`) | `XAU` + 150+ currencies | Yes |
| **Metals.dev** | Starter Paid / Prod | `$1.79` / `~$39.99` | `UNVERIFIED` | 100 req/mo (daily close) | 2,000 / 100,000 req | Up to 60s on paid tiers | `XAU` + 170+ currencies | 5+ years (30d/req cap) |
| **GoldPriceZ** | Free (with site URL reg.) | `$0` *(comm. tiers `UNVERIFIED`)* | `UNVERIFIED` | 30–60 req/hr (~44.6k/mo) | Site-bound key | Live/recent | `XAU` + 150+ currencies + karats | Limited/Recent |
| **Commodities-API** | Basic / Enterprise | Entry–`$349.99` | ~17% annual off | Trial only | Tiered | 60-min to 1-min/1s | `XAU` + world currencies | Yes (DB storage Enterprise-only) |
| **Marketstack** | Professional *(first w/ Commodities)* | `$43.99–$49.99` | Discounted annual | 100 req/mo (EOD stocks) | 100,000 req/mo | Real-time + EOD | `/v2/commodities` (XAU/USD) | 15y EOD + 10k intraday |
| **Twelve Data** | Venture / Enterprise | Custom Sales | Custom Sales | Personal/internal only | Custom | Real-time / 1-min | `XAU/USD` | Yes |
| **Finnhub** | Enterprise | Custom Sales | Custom Sales | Personal only (`$49–$199` also Personal) | Custom | Real-time | Forex/XAU | Yes |
| **FMP** | Enterprise Display | Custom Sales | Custom Sales | Personal only (`$0–$139` also Personal) | Custom | Real-time / EOD | `XAUUSD` | Yes |
| **ExchangeRate-API** *(FX)* | Pro / Business | `$10.00` / `$30.00` | `$8.33` / `$25.00` | Non-commercial | 30k / 125k req | 60-min (`Pro`), 5-min (`Business`) | 165+ FX (all 14 Arab currencies) | Yes |
| **Open Exchange Rates** *(FX)* | Developer / Enterprise | `$12.00` / `$47.00` | `$10.00` / `$39.17` | 1k/mo (USD base, attribution) | 10k / 100k req | 60-min (`Dev`), 30-min (`Ent`), 5-min (`Unlim $97`) | 200+ FX (all 14 Arab currencies) | Back to 1999 |

---

## 5. Commercial Licensing Comparison (12 Criteria)

Classifications: `VERIFIED_ALLOWED` | `VERIFIED_PROHIBITED` | `PLAN_DEPENDENT` | `UNVERIFIED`

| Licensing Criterion | GoldAPI | Metals-API | MetalpriceAPI | Metals.dev | GoldPriceZ | Commodities-API | Marketstack | Twelve Data | Finnhub / FMP | ExchangeRate-API | OXR |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1. Commercial public display | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `VERIFIED_ALLOWED` |
| 2. Display spot prices | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | N/A (FX) | N/A (FX) |
| 3. Derived gram prices | `VERIFIED_ALLOWED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | N/A | N/A |
| 4. Derived karat prices | `VERIFIED_ALLOWED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | N/A | N/A |
| 5. Arab currency conversion | `VERIFIED_ALLOWED` | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` |
| 6. Redis caching | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` |
| 7. PostgreSQL historical DB | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` |
| 8. Public historical charts | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `PLAN_DEPENDENT` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` |
| 9. Internal BFF endpoints | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` |
| 10. Public API redistribution | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` | `UNVERIFIED` | `UNVERIFIED` |
| 11. Backup / failover usage | `VERIFIED_ALLOWED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` |
| 12. Post-cancellation retention | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` | `UNVERIFIED` |

*Notes:*
- *Commodities-API restricts Basic/Standard/Advanced to in-memory caching only (`PLAN_DEPENDENT`); permanent DB storage requires Enterprise.*
- *Twelve Data Business+ requires mandatory attribution (`"Data provided by Twelve Data"` with dofollow link).*
- *GoldPriceZ's free website key flow lacks explicit commercial EULA clarity for multi-country monetized portals (`UNVERIFIED`).*

---

## 6. Arab Market Data Architecture Comparison

| Architecture | Description | Accuracy | Legal Risk | Complexity | Latency | Est. Monthly Cost |
|---|---|---|---|---|---|---|
| **Option A: Single Gold Provider** | One `XAU` + currency feed | Good for GCC; weaker on volatile Arab FX | Low if GoldAPI Pro / Metals-API Silver | **Low** | Low (Redis) | `$40–$99/mo` |
| **Option B: Gold + Independent FX** | `XAU/USD` + dedicated 165+ FX API | **Higher** (dedicated central-bank FX for all 14 Arab currencies) | Low | Medium | Low (Redis) | `$28–$43/mo` |
| **Option C: Multi-Gold Failover** | Primary + Backup `XAU` feed | High + Anomaly cross-checking | Low | Medium | Low | `$45–$116/mo` |
| **Option D: Hybrid (Recommended)** | Low-cost Primary `XAU/USD` + Independent Arab FX + Low-cost Backup `XAU/USD` | **Highest** (FX isolation + anomaly cross-check + clear spot vs local labeling) | **Lowest** (redundant resilience) | Medium | Low (Redis) | **`~$46.65–$56.99/mo`** |

---

## 7. Realistic Monthly Request & Cost Model

Because our architecture uses **server-side scheduled ingestion + Redis caching + single-flight deduplication + PostgreSQL snapshots**, visitor traffic hits Redis/Next.js ISR, **not** the upstream provider. All 14+ Arab currencies and all karats (`24K, 22K, 21K, 18K, 14K`) are computed from **one** `XAU/USD` spot fetch + **one** `USD` base FX table fetch!

### 7.1 Upstream Request Volume (Worst-Case 24/7 = 43,200 min/month)

| Scenario | Daily Visitors | Refresh Interval | Primary `XAU` Calls/mo | Backup `XAU` Calls/mo | FX Calls/mo (60-min) | Total Upstream Calls/mo |
|---|---:|---|---:|---:|---:|---:|
| **Small** | 1,000 | 15 min | 2,880 | ~100 (outage/anomaly) | 720 | **3,700** |
| **Medium** | 10,000 | 10 min | 4,320 | ~150 | 720 | **5,190** |
| **Large** | 100,000 | 5 min | 8,640 | ~250 | 720 *(or 2,880 at 15m)* | **9,610 – 11,770** |

### 7.2 Monthly Provider Cost by Architecture

- **Small / Medium (10–15 min updates, 1k–10k visitors/day):**
  - `Metals-API Bronze` (5,000 calls/mo, 10-min updates): `$33.32/mo` annual (`$39.99/mo` monthly)
  - `ExchangeRate-API Pro` (30,000 calls/mo, 60-min FX): `$8.33/mo` annual (`$10.00/mo` monthly)
  - `MetalpriceAPI Essential` (1,000 calls/mo backup): `$5.00/mo` annual (`$7.00/mo` monthly)
  - **Total:** **`$46.65/mo` (annual)** or **`$56.99/mo` (monthly)**
- **Large (5-min updates, 100k visitors/day):**
  - Upgrade Primary to `Metals-API Silver` (10,000 calls/mo, 60s updates): `$66.66/mo` annual (`$79.99/mo` monthly)
  - **Total:** **`$79.99/mo` (annual)** or **`$96.99/mo` (monthly)** — still below GoldAPI Pro alone (`$99/mo`) while including independent FX + backup!

---

## 8. Top 5 Candidate Rankings & Recommendations

1. **Metals-API (Bronze `$33.32/mo` eff. or Silver `$66.66/mo` eff.)** — Best low-cost primary candidate with explicit paid commercial licensing and explicit documentation for permanent historical database storage.
2. **GoldAPI.io (Pro `$99/mo`)** — Strongest explicit wording for `"receive, process and display"` and unlimited REST, ideal if budget permits `$99/mo`.
3. **MetalpriceAPI (Essential `$5/mo` eff. / Basic)** — Best ultra-low-cost backup/verification provider (operated by Lyker Labs LLC, clear paid-tier commercial rule).
4. **Metals.dev (`$1.79–$39.99/mo`)** — Attractive low-cost quota model and 170+ currencies, but requires written confirmation of commercial public display & DB persistence terms before relying on it.
5. **Marketstack (Professional `$43.99–$49.99/mo`)** — Viable general-market fallback with `/v2/commodities`, though less specialized for precious-metal karats/LBMA than dedicated APIs.

### Recommended Stack (Option D — Hybrid)
- **Best Low-Cost Primary:** **Metals-API (Bronze `$33.32/mo` annual)** (upgrade to **Silver** for 5-min/60s cadence).
- **Best Backup Provider:** **MetalpriceAPI (Essential `$5/mo` annual)**.
- **Best Low-Cost FX Provider (All 14 Arab Currencies):** **ExchangeRate-API (Pro `$8.33/mo` annual)** (or **Open Exchange Rates Developer `$10/mo` annual**).
- **Cheapest Legally Sustainable Architecture:** **Option D Hybrid (`~$46.65/mo` annual)** with server-side Redis caching (`5–15 min` TTL), PostgreSQL historical snapshots, and strict separation of international spot vs local retail disclaimers.

---

## 9. Unverified Questions & Explicit Blockers

Before purchasing any subscription or starting Phase 5.3.1:
1. Obtain written confirmation from **Metals-API** and **MetalpriceAPI** regarding: (a) Arab-world public commercial display (`SA, AE, KW, QA, BH, OM, JO, EG, MA, TN, DZ, IQ, LB, LY`), (b) internal Next.js BFF `/api/prices/*` routes, (c) post-cancellation historical DB retention, and (d) required UI attribution.
2. Obtain written confirmation from **ExchangeRate-API** regarding BFF display of converted Arab FX rates and attribution.
3. Explicitly approve the selected subscription tier and provider architecture.

**STOPPED.** No API keys, live requests, code changes, or Phase 5.3.1 work were executed.
