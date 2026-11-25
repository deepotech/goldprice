# PHASE 5.3.0 — Gold Price Providers: Commercial Licensing & API Terms Verification

**Date:** 2026-11-25  
**Branch:** `master` (Latest commit: `40aa92c`)  
**Primary Market:** Saudi Arabia (`SA` / `SAR`)  
**Research Scope:** Official provider documentation, pricing pages, and Terms of Service / EULA only  
**Status:** **PHASE 5.3.0 PASSED** *(Research complete; written provider confirmations still required before live commercial activation)*

---

## 1. Executive Summary

Both **GoldAPI.io** and **Metals-API** were evaluated strictly against their official websites, pricing pages, documentation, and legal terms as of **2026-11-25**.

- **Neither provider permits commercial or public display on its Free tier.** Paid subscriptions are mandatory for any public-facing website.
- **GoldAPI.io (Pro `$99/mo` or Business `$169/mo`)** explicitly permits receiving, processing, and displaying gold data (including derived gram/karat prices and `SAR` conversion) inside a commercial application, explicitly acknowledges caching and redundant/alternative backup providers, and offers unlimited REST requests. However, **long-term PostgreSQL raw-response retention**, **post-cancellation data deletion obligations**, **exact public UI attribution wording**, and **publicly callable `/api/prices/*` JSON endpoints** remain **UNVERIFIED** and require written confirmation.
- **Metals-API (Copper `$19.99/mo` through Rhodium `$999/mo`)** explicitly licenses paid-tier responses for *"public and commercial purposes"* and its official docs explicitly endorse permanent database storage of historical JSON responses to avoid redundant calls. However, **public API redistribution** is prohibited without an enterprise/redistribution agreement, **Saudi Arabia commercial display** is not explicitly addressed, and **post-cancellation retention** and **attribution wording** remain **UNVERIFIED**.
- **No live API requests were made, no API keys were requested or stored, and no provider code was modified.**

---

## 2. Official Source Register

All sources were accessed on **2026-11-25** via official provider domains:

| Provider | Source Type | Official URL | Explicit vs Ambiguous | Intended Use Case Supported |
| :--- | :--- | :--- | :--- | :--- |
| **GoldAPI.io** | Homepage & Pricing | `https://www.goldapi.io/` | Explicit | Tier pricing, request quotas (150/mo Free, Unlimited REST Pro/Business), `XAU/SAR` endpoint |
| **GoldAPI.io** | Terms of Service (Sec. 2, 12, 17, Jurisdiction) | `https://www.goldapi.io/terms` | Explicit on display/resale/caching; Ambiguous on DB retention & Saudi specifics | Commercial display in-app, caching, backup providers, non-redistribution, cancellation |
| **Metals-API** | Pricing Page | `https://metals-api.com/pricing` | Explicit | Plan tiers (Copper–Rhodium), monthly/annual pricing, call caps, 10-min/60-sec cadence |
| **Metals-API** | Terms & Conditions / EULA (Klazify Inc.) | `https://metals-api.com/` (Terms / EULA) | Explicit on Free vs Paid & non-competition; Ambiguous on post-cancellation & attribution | Commercial use on paid plans, anti-competing-API clause, refund/cancellation |
| **Metals-API** | Official Documentation | `https://metals-api.com/` (Docs) | Explicit on caching & historical DB storage | Short-term live caching, long-term historical DB storage, `XAU` + `SAR` |

---

## 3. GoldAPI.io — Detailed Licensing Findings

### 3.1 Quoted Official Wording (`https://www.goldapi.io/terms`)
- **Section 2 (Licence and Permitted Use):**
  > *"Subject to Your compliance with these Terms and payment of all applicable fees, GoldAPI.io grants You a limited, non-exclusive, non-transferable and revocable licence to access and use the Service within Your applications and business systems. You may receive, process and display GoldAPI.io Data to end users of Your application where: the Data is used as part of Your application or service; Your end users do not receive independent or unrestricted access to the GoldAPI.io Service; You do not resell or redistribute the GoldAPI.io API itself; You do not provide Your GoldAPI.io API credentials to third parties..."*
- **Restrictions:**
  > *"Unless expressly authorised in writing by GoldAPI.io, You may not: resell, sublicense, rent, lease or independently redistribute access to the GoldAPI.io API... reproduce or redistribute substantial portions of GoldAPI.io Data as a competing market-data product or service..."*
- **Resilience, Caching & Backup Providers:**
  > *"...local storage where permitted; fallback behaviour; redundant systems; alternative data providers; and independent validation of important market data."*
- **Termination & Cancellation (Sec. 12 & 17):**
  > *"Upon termination: Your right to access the Service ends; Your API credentials may be revoked..."* Fees already paid are generally non-refundable.
- **Jurisdiction & Regulatory Risk:** Governed by the laws of **Victoria, Australia**; GoldAPI.io may suspend access if use *"exposes GoldAPI.io or its suppliers to legal or regulatory risk"*.

### 3.2 Answers to the 14 Required Licensing Questions (GoldAPI.io)
1. **Public commercial display?** **PLAN_DEPENDENT** — Permitted on paid tiers (Pro/Business) inside your application; Free tier is 150 req/month for evaluation.
2. **Derived prices per gram?** **VERIFIED_ALLOWED** — Explicitly covered by *"receive, process and display GoldAPI.io Data"*.
3. **Karat calculations (24K, 22K, 21K, 18K)?** **VERIFIED_ALLOWED** — Covered by *"process and display"* and native gram-per-karat support.
4. **SAR conversion & display?** **VERIFIED_ALLOWED** — Supported across 72 currencies including `SAR` (`/api/XAU/SAR`).
5. **Redis caching?** **VERIFIED_ALLOWED** — Terms explicitly reference caching and fallback resilience.
6. **PostgreSQL persistence (raw vs derived)?** **UNVERIFIED** — Terms say *"local storage where permitted"* without defining permanent raw-response DB retention vs derived snapshots.
7. **Historical snapshots & charts?** **UNVERIFIED** — Historical API endpoints are `PLAN_DEPENDENT`, but permanent retention of raw historical snapshots in PostgreSQL for public charting is not explicitly cleared in public terms.
8. **Attribution / source-display requirements?** **UNVERIFIED** — Removing embedded copyright/proprietary notices is prohibited, but no exact public UI attribution string is specified.
9. **Request limits / display restrictions?** Free: 150 shared req/mo; Pro (`$99/mo`): Unlimited REST; Business (`$169/mo`): Unlimited REST + MCP + WebSocket (5 connections, 20 channels).
10. **Expose via our own public API?** **VERIFIED_PROHIBITED** (for raw/independent access) / **UNVERIFIED** (for our own `/api/prices/*` BFF endpoints if externally callable without strict origin/rate controls).
11. **Redistribution or sublicensing restrictions?** Strictly prohibited to resell, sublicense, or redistribute raw API access or build a competing data service.
12. **Does subscription tier explicitly permit intended use?** Pro (`$99/mo`) and Business (`$169/mo`) permit commercial in-app display, subject to clarifying public `/api/prices/*` access and DB retention.
13. **Post-cancellation stored data?** **UNVERIFIED** — Terms revoke API access upon termination but are silent on deleting previously stored historical records.
14. **Backup / failover source?** **VERIFIED_ALLOWED** — Terms explicitly encourage *"redundant systems; alternative data providers"*.

---

## 4. Metals-API — Detailed Licensing Findings

### 4.1 Quoted Official Wording (`https://metals-api.com/`)
- **Free vs Paid Commercial Use (EULA):**
  > *"The Free plan cannot be used for any commercial or public use or redistribution under any circumstances. The responses provided in the free plan are licensed for personal use and for testing use only. Only the responses generated using a paid subscription are licensed to allow public and commercial purposes and/or redistribution."*
- **Non-Competition / Anti-Repackaging (EULA):**
  > *"Under no circumstances are users authorized to use the information obtained from The Product to create, train, support, or commercialize a competing API, software, database, or service... This includes repackaging or redistributing the data in a way that competes with or replaces The Product."*
- **Caching & Historical Storage (Official Documentation):**
  - Recommends short-term server-side caching aligned with plan update cadence (10 or 60 minutes) and explicitly permits long-term/permanent database storage of historical JSON responses (*"Historical data points (past dates) do not change once recorded. You can (and should) safely store verified historical JSON responses permanently or long-term in your database"*).

### 4.2 Answers to the 14 Required Licensing Questions (Metals-API)
1. **Public commercial display?** **PLAN_DEPENDENT** — Strictly prohibited on Free; permitted on paid subscriptions.
2. **Derived prices per gram?** **PLAN_DEPENDENT** — Permitted as commercial in-app display on paid plans; confirm calculator derivation explicitly if needed.
3. **Karat calculations?** **PLAN_DEPENDENT** — Supported on paid plans; derived calculator formulas not individually enumerated in EULA.
4. **SAR conversion & display?** **PLAN_DEPENDENT** — `SAR` currency conversion is supported on paid tiers.
5. **Redis caching?** **VERIFIED_ALLOWED** — Explicitly recommended in official docs.
6. **PostgreSQL persistence (raw vs derived)?** **PLAN_DEPENDENT** — Official docs explicitly endorse storing historical JSON responses in a database on paid plans, provided it is not commercialized as a competing database/API.
7. **Historical snapshots & charts?** **PLAN_DEPENDENT** — Historical endpoints and permanent DB caching are documented for paid plans; bulk public archive redistribution is prohibited.
8. **Attribution / source-display requirements?** **UNVERIFIED** — No single universal UI attribution string is published in public EULA excerpts.
9. **Request limits / display restrictions?** 50 one-time Free calls; Paid tiers scale from 2,500 calls/mo (10-min updates) to 5,000,000 calls/mo (60-sec updates). Soft-limit overage ~$0.032435/call.
10. **Expose via our own public API?** **VERIFIED_PROHIBITED** on standard paid plans (anti-competing-API / repackaging clause); requires a custom enterprise/redistribution license.
11. **Redistribution or sublicensing restrictions?** Prohibited to repackage or redistribute in a way that competes with or replaces Metals-API.
12. **Does subscription tier explicitly permit intended use?** Paid tiers (e.g., Silver `$79.99/mo` for 60s updates) permit public/commercial display, except public API redistribution requires enterprise licensing.
13. **Post-cancellation stored data?** **UNVERIFIED** — EULA addresses Stripe billing and 72-hour refund claims, not post-cancellation deletion of historical DB records.
14. **Backup / failover source?** **UNVERIFIED** — Public EULA does not explicitly address multi-provider failover usage.

---

## 5. Commercial-Use Comparison Table

| Requirement | GoldAPI | Metals-API |
|---|---|---|
| Commercial public display | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` |
| Derived gram prices | `VERIFIED_ALLOWED` | `PLAN_DEPENDENT` |
| Karat calculations | `VERIFIED_ALLOWED` | `PLAN_DEPENDENT` |
| SAR display | `VERIFIED_ALLOWED` | `PLAN_DEPENDENT` |
| Redis caching | `VERIFIED_ALLOWED` | `VERIFIED_ALLOWED` |
| PostgreSQL persistence | `UNVERIFIED` | `PLAN_DEPENDENT` |
| Historical charts | `UNVERIFIED` | `PLAN_DEPENDENT` |
| Attribution | `UNVERIFIED` | `UNVERIFIED` |
| Public API redistribution | `VERIFIED_PROHIBITED` | `VERIFIED_PROHIBITED` |
| Saudi audience | `UNVERIFIED` | `UNVERIFIED` |
| Required subscription | `PLAN_DEPENDENT` | `PLAN_DEPENDENT` |
| Outstanding questions | `UNVERIFIED` | `UNVERIFIED` |

*(Saudi Arabia note: Neither provider's public terms mention any prohibition against Saudi Arabia; however, per audit policy, absence of a prohibition is never treated as verified permission, so Saudi commercial display is classified `UNVERIFIED` pending written confirmation.)*

---

## 6. Subscription and Cost Comparison (Official Pages, Accessed 2026-11-25)

### GoldAPI.io
| Plan | Monthly Price | Annual Price | Request Limit | Update / Features |
| :--- | :--- | :--- | :--- | :--- |
| **Free** | `$0` | — | 150 shared req/mo | Evaluation only (REST + WS token + MCP) |
| **Pro** | `$99/mo` | Unverified (Stripe monthly) | **Unlimited REST** | 72 currencies, historical data, no WebSocket/MCP |
| **Business** | `$169/mo` | Unverified (Stripe monthly) | **Unlimited REST + MCP** | WebSocket streaming (5 conn, 20 channels) |

### Metals-API
| Plan | Monthly Price | Annual Price | Request Limit | Update Frequency |
| :--- | :--- | :--- | :--- | :--- |
| **Free** | `$0` | — | 50 one-time calls | Personal/testing ONLY (no commercial/public use) |
| **Copper** | `$19.99/mo` | `~$199.90/yr` (~17% off) | 2,500 calls/mo | 10-minute updates |
| **Bronze** | `$39.99/mo` | `~$399.90/yr` | 5,000 calls/mo | 10-minute updates |
| **Silver** | `$79.99/mo` | `~$799.90/yr` | 10,000 calls/mo | **60-second updates** |
| **Gold** | `$149.99/mo` | Annual discount (~17%) | 100,000 calls/mo | 60-second updates |
| **Platinum** | `$219.99/mo` | Annual discount (~17%) | 500,000 calls/mo | 60-second updates |
| **Palladium** | `$479.99/mo` | Annual discount (~17%) | 1,000,000 calls/mo | 60-second updates |
| **Rhodium** | `$999.00/mo` | Annual discount (~17%) | 5,000,000 calls/mo | 60-second updates |

*(Metals-API soft-limit overages cost ~$0.032435/call and can be disabled in account settings.)*

---

## 7. Unverified Questions Requiring Written Provider Confirmation

Before purchasing a subscription or enabling live commercial display, obtain written confirmation (email/support ticket) on:

1. **Saudi Arabia Commercial Display:** Confirm that displaying spot, gram, and karat prices in `SAR` on a commercial, ad/affiliate-monetized website targeting Saudi Arabia is permitted.
2. **Internal BFF API Routes (`/api/prices/current`, `/api/prices/history`):** Confirm that server-rendered/BFF endpoints serving our own frontend (with rate-limiting and no third-party raw feed resale) do not violate anti-redistribution clauses.
3. **PostgreSQL Historical Persistence:** Confirm that storing daily/intraday derived snapshots in PostgreSQL for historical charts is permitted (especially for GoldAPI.io).
4. **Post-Cancellation Data Retention:** Confirm whether stored historical snapshots in PostgreSQL may be retained after subscription cancellation.
5. **Exact Attribution Format:** Confirm required UI attribution text/link (if any).

---

## 8. Recommended Provider Selection

- **Primary Candidate:** **GoldAPI.io (Pro at `$99/mo`)** — Offers unlimited REST requests, explicit permission to *"receive, process and display"* data in commercial applications, explicit allowance for caching and alternative/backup providers, and native `XAU/SAR` + gram/karat support.
- **Backup Candidate:** **Metals-API (Bronze `$39.99/mo` or Silver `$79.99/mo`)** — Lower entry cost and explicit documentation supporting permanent historical DB storage, making it a strong secondary/backup provider once written confirmation is obtained.

---

## 9. Explicit Blockers Before Live Integration

1. **Written Licensing Confirmations:** Obtain responses to Section 7 items 1–5 from the chosen provider(s).
2. **Paid Subscription Purchase:** Free tiers on both providers are non-commercial/evaluation only.
3. **Public API Protection:** Ensure `/api/prices/*` routes cannot be abused as an open public proxy/redistribution feed before live data is enabled.
4. **Approval Gate:** Explicit user authorization is required before Phase 5.3.1 or any live provider integration.
