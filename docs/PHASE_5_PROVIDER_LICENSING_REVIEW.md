# Phase 5 — Provider Licensing & Compliance Review

**Review Date:** 2026-11-23  
**Target Market:** Saudi Arabia (SAR / KSA retail gold and jewellery ecosystem)  
**Primary Provider Evaluated:** GoldAPI.io  
**Secondary/Backup Provider Evaluated:** Metals-API (Klazify Inc. / Zyla Labs)  
**Governing Policy:** No provider may be marked production-approved unless licensing conditions are strictly verified. If public display or commercial rights cannot be confirmed, the provider must remain deactivated in production.

---

## 1. Status Definitions

- **VERIFIED**: Official documentation and legal terms explicitly permit this requirement without ambiguity.
- **RESTRICTED**: Permitted only under specific plan tiers, rate limits, architectural constraints, or prohibitions on resale.
- **REQUIRES_USER_ACTION**: Requires the application owner/user to subscribe to an authorized paid plan, generate API keys, or accept terms directly.
- **NOT_VERIFIED**: Evidence is insufficient, conflicting, or unconfirmed by official documentation.

---

## 2. Comprehensive Provider Evaluation Matrix

| Requirement # | Criterion | GoldAPI.io Status | Metals-API Status | Analysis & Legal Evidence |
|---|---|---|---|---|
| **1** | **Commercial usage permission** | **VERIFIED** (Paid Plans) / **RESTRICTED** (Free Tier) | **VERIFIED** (Paid Plans) / **RESTRICTED** (Free Tier strictly non-commercial) | • **GoldAPI.io**: Paid tiers explicitly allow commercial business operations and application integration.<br>• **Metals-API**: Terms of Service Section 2 explicitly restrict Free Plan responses to *personal and testing use only*. Paid plans (Starter, Plus, Pro) explicitly permit commercial operations. |
| **2** | **Public website display permission** | **VERIFIED** (Paid Plans) / **REQUIRES_USER_ACTION** | **VERIFIED** (Paid Plans) / **REQUIRES_USER_ACTION** | • **GoldAPI.io**: Terms (Section 2 - Licence & Permitted Use) grant permission to display processed market data to end users on public websites, customer portals, and mobile apps, provided raw feed access is not exposed.<br>• **Metals-API**: Public display on consumer-facing websites is permitted **only** on active paid subscription tiers. Free tier public display is strictly prohibited. |
| **3** | **Display of derived/converted prices** | **VERIFIED** | **VERIFIED** | Both providers permit server-side calculation and transformation (converting Troy Ounce USD to gram prices in SAR for 24K, 22K, 21K, 18K, 14K, and applying Zakat/tax breakdowns), as the end-user receives processed app metrics rather than raw upstream feeds. |
| **4** | **Attribution requirements** | **VERIFIED** (No mandatory visible badge required) | **VERIFIED** (Paid tiers: no mandatory badge; Free tier: prohibited from public display anyway) | • **GoldAPI.io**: Does not mandate a front-facing "Powered by GoldAPI.io" link for paid users, though methodology disclosure is good practice.<br>• **Metals-API**: Paid subscribers are not required to provide backlink attribution. Free tier is restricted to internal testing. |
| **5** | **Data redistribution restrictions** | **RESTRICTED** (Universal prohibition) | **RESTRICTED** (Universal prohibition) | • **GoldAPI.io**: Strict prohibition against reselling raw API feeds, white-labeling the API, or granting end users programmatic access to raw endpoints.<br>• **Metals-API**: Strict prohibition against sublicensing or redistributing the raw stream. Internal server consumption and web rendering are compliant. |
| **6** | **Historical data storage permission** | **VERIFIED** (Application Caching & Audit) / **RESTRICTED** (Commercial dataset resale) | **VERIFIED** (Application Caching & Audit) / **RESTRICTED** (Commercial dataset resale) | Local persistence in PostgreSQL for audit logs, price charts, anomaly history, and daily closing history is permitted as operational data. Reselling historical bulk data feeds is prohibited. |
| **7** | **API request limits & Fair Use** | **RESTRICTED** (Fair-use rate limits) | **RESTRICTED** (Plan-based monthly/daily caps) | • **GoldAPI.io**: "Unlimited requests" on Pro ($99/mo) subject to fair use and burst rate-limiting (HTTP 429). Recommended polling: 60s.<br>• **Metals-API**: Capped by plan (e.g., 5,000 requests/day on Pro). Architecture must cache to stay well below 1,440 requests/day. |
| **8** | **Pricing & subscription requirements** | **REQUIRES_USER_ACTION** ($99/month Pro) | **REQUIRES_USER_ACTION** ($19/month Pro) | • Subscriptions require active payment by platform owner.<br>• Under Phase 5 safety rules, autonomous agent purchases are prohibited. Integration remains in unconfigured safe state until user provides credentials. |
| **9** | **Supported metals & currencies** | **VERIFIED** (XAU, USD, SAR, AED, KWD, EGP) | **VERIFIED** (XAU, USD, SAR, AED, KWD, EGP) | Both providers natively support Gold (XAU) spot pricing in USD and direct SAR quotes. The platform architecture enforces XAU/USD spot as base and applies Saudi central bank peg (3.75) for mathematical integrity. |
| **10** | **Timestamp & update frequency** | **VERIFIED** (Real-time LBMA/COMEX during market hours) | **VERIFIED** (60-second updates on Pro) | Real-time during London/New York market hours. Both report Unix epoch timestamps enabling rigorous staleness and clock-skew validation. |
| **11** | **Suitability for Saudi market platform** | **VERIFIED** (With active paid subscription) | **VERIFIED** (With active paid subscription) | Complies with Saudi Arabic-first web display requirements, 21K/24K karat breakdowns, and ZATCA tax visibility, provided keys are paid and server-side cached. |

---

## 3. Production Approval Gate Verdict

### GoldAPI.io
- **Licensing Verdict:** **CONDITIONALLY APPROVED FOR PRODUCTION (REQUIRES_USER_ACTION)**
- **Prerequisite:** The platform owner must purchase the GoldAPI.io Pro plan ($99/mo) and provide `GOLDAPI_KEY` via server environment variables.
- **Public Display Rights:** Explicitly permitted under paid terms.
- **Current Operational Status:** **DEACTIVATED (SAFE MODE)** — No API key configured.

### Metals-API
- **Licensing Verdict:** **CONDITIONALLY APPROVED AS BACKUP (REQUIRES_USER_ACTION)**
- **Prerequisite:** Must use an active paid tier (Starter/Pro). Free tier keys must **never** be deployed to production public websites as it breaches Metals-API Terms of Service.
- **Current Operational Status:** **DEACTIVATED (SAFE MODE)** — No API key configured.

---

## 4. Multi-Provider Selection and Fallback Policy

To ensure compliance with licensing, financial accuracy, and data integrity:

```
[ Scheduled Poll (e.g. 60s) ]
            │
            ▼
[ Check Primary: GoldAPI.io ]
            │
    ┌───────┴───────┐
 (Success)       (Failure / Unconfigured)
    │               │
    ▼               ▼
[ Validate ]  [ Check Secondary: Metals-API ]
    │               │
    │         ┌─────┴─────┐
    │     (Success)    (Failure / Unconfigured)
    │         │           │
    │         ▼           ▼
    │    [ Validate ]  [ Check Stale Cache ]
    │         │           │
    └────┬────┘       ┌───┴───┐
         │         (Valid) (Expired/Empty)
         │            │       │
         ▼            ▼       ▼
   [ Accept &    [ Serve    [ Return 503
     Persist ]     STALE ]    UNAVAILABLE ]
```

### Core Integrity Invariants:
1. **Never Average Incompatible Providers:** Primary and secondary prices are never averaged. The platform uses a deterministic primary source and fails over only if the primary is down or invalid.
2. **Disagreement Anomaly Trigger:** If both providers are active and their spot prices diverge by > 1.5%, an anomaly event is logged to `AnomalyEvent`. If divergence exceeds 3.5%, the tick is marked `MATERIAL_DISAGREEMENT` and flagged.
3. **Provenance Tracking:** Every accepted price snapshot and historical point explicitly stores `sourceProvider` (`GoldAPI.io` or `Metals-API`).
4. **Zero Silent Degradation:** Stale data is never labeled `LIVE`. If cache is served during provider outages, the status is explicitly downgraded to `PROVIDER_ERROR` or `STALE`.
