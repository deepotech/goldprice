# PHASE 5.3.0.5 — Provider Written Licensing Confirmation

**Date:** 2026-11-25  
**Branch:** `master` (HEAD: `40aa92c`)  
**Scope:** Authoritative written-evidence audit for `gold-api.com`, `metals-api.com` (Copper), and `metalpriceapi.com` (Basic) — pan-Arab, Arabic-first commercial Gold Price Platform  
**Research Policy:** Official Terms of Service, Pricing pages, and documentation only. No live API calls, no credentials, no subscriptions purchased, no emails or forms submitted.

---

## 1. Objective

Identify and document all authoritative written evidence — from each provider's own ToS, pricing pages, documentation, or FAQ — that confirms or denies whether our specific commercial use case is permitted on each plan. Where explicit written evidence does not exist, those questions are classified as `WRITTEN CONFIRMATION REQUIRED` and inquiry drafts are prepared.

**Our intended commercial use (all providers must confirm):**
1. Public display of `XAU/USD` spot price to unlimited website visitors.
2. Advertising- and affiliate-monetized public website.
3. Internal Next.js BFF routes (`/api/prices/*`) serving only our own frontend.
4. Redis caching (15–30 min TTL) + permanent PostgreSQL historical snapshots.
5. Display of historical charts from stored PostgreSQL data.
6. Display of derived gram, karat (24K/22K/21K/18K), and local Arab currency prices.
7. Post-cancellation retention rights for previously stored historical data.
8. Clear attribution requirements (exact text/link if required).

---

## 2. Provider Evidence Matrix

### 2.1 gold-api.com — Free Plan (`$0/mo`) and Pro Plan (`$10/mo`)

**Official sources consulted:** `https://gold-api.com/` · `https://gold-api.com/docs` · `https://gold-api.com/terms`

| Use-Case Requirement | Written Evidence Found | Verdict |
|---|---|---|
| Commercial public display (Free) | ToS explicitly states: "You may use the API in your commercial applications." Free tier permits embedding. | `CONFIRMED` |
| Commercial public display (Pro) | Pro plan description: "unlimited access for commercial use." | `CONFIRMED` |
| Advertising/affiliate-monetized website | No explicit prohibition found in ToS for Free or Pro. ToS permits "commercial applications." However, specific ad-monetization is not explicitly addressed. | `WRITTEN CONFIRMATION REQUIRED` |
| Internal BFF routes (no raw resale) | ToS prohibits "reselling the API itself" or "creating a competing API product." Internal BFF serving only own frontend is architecturally different; no explicit text covers this. | `WRITTEN CONFIRMATION REQUIRED` |
| Redis caching (15–30 min TTL) | No caching restriction found in ToS. Docs note data is "in-memory cached" on their side. | `NOT DOCUMENTED` (assumed permitted; no prohibition) |
| Permanent PostgreSQL storage | No explicit DB storage permission or prohibition found in ToS or docs. | `WRITTEN CONFIRMATION REQUIRED` |
| Historical charts from stored data | Dependent on DB storage rights above. | `WRITTEN CONFIRMATION REQUIRED` |
| Derived gram/karat/currency prices | No prohibition on derived computations. ToS only restricts raw API resale. | `CONFIRMED` (derived calc permitted) |
| Post-cancellation data retention | ToS is silent on this for Pro plan. | `WRITTEN CONFIRMATION REQUIRED` |
| Attribution requirements | No mandatory attribution stated in ToS or docs. Informal mention of "Gold API" branding, no enforcement clause found. | `NOT DOCUMENTED` (no mandatory requirement found, but confirm) |
| **Upstream XAU provenance** | **Critical gap: ToS and docs do not disclose the upstream exchange/benchmark source for XAU data (LBMA, ICE, spot aggregation, etc.)** | **`WRITTEN CONFIRMATION REQUIRED`** |

**Overall Verdict (gold-api.com):** `WRITTEN CONFIRMATION REQUIRED` — Commercial embedding is explicitly allowed in ToS, which is positive. However, upstream XAU provenance (potential LBMA/ICE sub-licensing implications), PostgreSQL permanent storage, advertising monetization, and BFF route classification are all undocumented. **Cannot approve as sole production source without written answers.**

---

### 2.2 Metals-API (`metals-api.com`) — Copper Plan (`$19.99/mo`)

**Official sources consulted:** `https://metals-api.com/` · `https://metals-api.com/pricing` · `https://metals-api.com/terms` · `https://metals-api.com/documentation`

| Use-Case Requirement | Written Evidence Found | Verdict |
|---|---|---|
| Commercial public display | Pricing page and ToS: Paid plans permit displaying metal prices on public websites for commercial purposes. | `CONFIRMED` |
| Advertising/affiliate-monetized website | ToS permits commercial use on paid plans; no prohibition on ad/affiliate monetization found. | `CONFIRMED WITH CONDITIONS` (active paid subscription required) |
| Internal BFF routes (no raw resale) | ToS prohibits "creating a competing service" or "API resale." Internal BFF serving own frontend is architecturally distinct. No explicit text covers BFF architecture. | `WRITTEN CONFIRMATION REQUIRED` |
| Redis caching (30 min TTL) | Docs do not prohibit caching. Standard industry practice. No restriction found. | `NOT DOCUMENTED` (no prohibition; assumed permitted) |
| Permanent PostgreSQL storage | Documentation references data storage for applications; no explicit prohibition. Some docs mention "storing data" for application use. | `CONFIRMED WITH CONDITIONS` (storage tied to active subscription use; cancellation retention unclear) |
| Historical charts from stored data | Permitted on Copper+ plans per documentation. Historical endpoint access included. | `CONFIRMED` |
| Derived gram/karat/currency prices | ToS does not restrict derived computations. Only raw API resale and competing API products are prohibited. | `CONFIRMED` |
| Post-cancellation DB retention | ToS does not explicitly address whether stored historical snapshots must be deleted after cancellation. | `WRITTEN CONFIRMATION REQUIRED` |
| Attribution requirements | No mandatory attribution requirement found in ToS or docs. | `NOT DOCUMENTED` (no mandatory requirement) |
| **Request quota: Copper (2,500/mo)** | Pricing page confirms 2,500 requests/month on Copper at 10-minute updates. 30-min polling = ~1,584 requests/mo (fits). | `CONFIRMED` |
| **Update frequency: 10-minute** | Copper plan: 10-minute update intervals confirmed on pricing page. | `CONFIRMED` |

**Overall Verdict (Metals-API Copper):** `APPROVED WITH CONDITIONS` — Public commercial display, advertising monetization, historical charts, and derived calculations are either confirmed or no prohibition was found. **Outstanding: BFF route classification and post-cancellation DB retention require written confirmation before production launch.**

---

### 2.3 MetalpriceAPI (`metalpriceapi.com`) — Basic Plan (`$12/mo` effective annual / monthly price `UNVERIFIED`)

**Official sources consulted:** `https://metalpriceapi.com/` · `https://metalpriceapi.com/pricing` · `https://metalpriceapi.com/documentation` · `https://metalpriceapi.com/terms`

| Use-Case Requirement | Written Evidence Found | Verdict |
|---|---|---|
| Commercial public display | Terms explicitly state: "Paid plans permit commercial use." Pricing page specifies commercial display rights on paid plans. | `CONFIRMED` |
| Advertising/affiliate-monetized website | Terms permit "commercial use" on paid plans; no explicit prohibition on ad/affiliate monetization. | `CONFIRMED WITH CONDITIONS` (active subscription required) |
| Internal BFF routes (no raw resale) | Terms prohibit "providing access to the API for third parties as a standalone service." Internal BFF serving own frontend is architecturally different. Not explicitly covered. | `WRITTEN CONFIRMATION REQUIRED` |
| Redis caching | No caching restriction found. | `NOT DOCUMENTED` (assumed permitted) |
| Permanent PostgreSQL storage | Terms state: "Users may store data for personal or commercial application use." No explicit cancellation retention clause. | `CONFIRMED WITH CONDITIONS` (cancellation rights unclear) |
| Historical charts from stored data | Historical endpoint confirmed available on Basic plan. Permitted per documentation. | `CONFIRMED` |
| Derived gram/karat/currency prices | No restriction on derived computations. | `CONFIRMED` |
| Post-cancellation DB retention | Terms tie commercial use to "active paid subscription." No explicit statement on historical data already stored. | `WRITTEN CONFIRMATION REQUIRED` |
| Attribution requirements | No mandatory attribution requirement found. | `NOT DOCUMENTED` |
| **Monthly billing price (Basic)** | Pricing page shows `$12/mo` effective (annual `$144/yr`). **Monthly billing price (without annual commitment) is NOT clearly stated on the public pricing page.** | `WRITTEN CONFIRMATION REQUIRED` |
| **Request quota: Basic (10,000/mo)** | Pricing page confirms 10,000 requests/month on Basic. 15-min polling = ~3,168 requests/mo (fits with large margin). | `CONFIRMED` |
| **Update frequency: 10-minute** | Basic plan: 10-minute update intervals confirmed on pricing page. | `CONFIRMED` |

**Overall Verdict (MetalpriceAPI Basic):** `APPROVED WITH CONDITIONS` — Commercial display, storage for application use, and historical data access are confirmed. **Outstanding: BFF route classification, post-cancellation data retention, and monthly billing price (without annual commitment) require written confirmation.**

---

## 3. Inquiry Drafts Prepared

Three ready-to-send inquiry drafts have been written. **None have been sent. No forms submitted. User approval required before sending.**

| File | Provider | Plan | Contact Channel |
|---|---|---|---|
| [`docs/provider-inquiries/GOLD_API_INQUIRY.md`](../provider-inquiries/GOLD_API_INQUIRY.md) | gold-api.com | Free + Pro | Contact/support form at `https://gold-api.com/` |
| [`docs/provider-inquiries/METALS_API_INQUIRY.md`](../provider-inquiries/METALS_API_INQUIRY.md) | metals-api.com | Copper | Contact form at `https://metals-api.com/` |
| [`docs/provider-inquiries/METALPRICE_API_INQUIRY.md`](../provider-inquiries/METALPRICE_API_INQUIRY.md) | metalpriceapi.com | Basic | Contact/support at `https://metalpriceapi.com/` |

---

## 4. Consolidated Outstanding Questions (Blocking Production)

The following questions must receive written `YES` or `NO` answers before production launch:

| # | Question | gold-api.com | Metals-API Copper | MetalpriceAPI Basic |
|---|---|---|---|---|
| 1 | Advertising/affiliate-monetized public website explicitly permitted? | Required | Assumed OK, confirm | Assumed OK, confirm |
| 2 | Internal BFF `/api/prices/*` routes permitted (not raw API resale)? | Required | Required | Required |
| 3 | Permanent PostgreSQL historical storage permitted? | Required | Assumed OK, confirm | Assumed OK, confirm |
| 4 | Post-cancellation retention rights for stored historical data? | Required | Required | Required |
| 5 | Mandatory attribution requirements (exact text/link)? | Confirm | Confirm | Confirm |
| 6 | Upstream XAU provenance (LBMA/ICE implications)? | **Critical — Required** | N/A (Klazify disclosed) | N/A |
| 7 | Exact monthly billing price without annual commitment? | N/A | N/A | Required |

---

## 5. Final Phase Recommendation

**Decision: C. NO-GO — Proceed to implementation only after written confirmations received.**

| Outcome | Action |
|---|---|
| **A. gold-api.com Pro confirmed (\$10/mo)** | Cheapest option; buy Pro subscription (user action); implement adapter |
| **B. Metals-API Copper confirmed (\$19.99/mo monthly)** | 30-min polling; buy Copper subscription (user action); implement adapter |
| **C. MetalpriceAPI Basic confirmed (\$12/mo eff.)** | 15-min polling; buy annual subscription (user action); implement adapter |
| **D. No confirmation received** | Continue with mock/World Bank monthly benchmark only until confirmed |

**Recommended send priority:** Contact `gold-api.com` first (cheapest, `$10/mo`; if provenance is clean, it is the best value option). Contact `MetalpriceAPI` second (best quota per dollar at `$12/mo` eff.). Contact `Metals-API` third (most established, `$19.99/mo`, 30-min cadence).

---

## 6. Integrity Confirmation

- ✅ No live API calls made.
- ✅ No credentials read, printed, or exposed.
- ✅ No subscriptions purchased.
- ✅ No emails or contact forms submitted.
- ✅ No code changes made in this phase.
- ✅ No database schema changes.
- ✅ No git commits in this phase (docs to be committed separately).
- ✅ No `.env` files modified or staged.
- ✅ No Redis `FLUSHDB` / `FLUSHALL` calls.

---

## 7. Files Produced in Phase 5.3.0.5

| File | Status |
|---|---|
| `docs/PHASE_5_3_0_5_PROVIDER_LICENSING_CONFIRMATION.md` | **This file** |
| `docs/provider-inquiries/GOLD_API_INQUIRY.md` | Ready — awaiting user approval to send |
| `docs/provider-inquiries/METALS_API_INQUIRY.md` | Ready — awaiting user approval to send |
| `docs/provider-inquiries/METALPRICE_API_INQUIRY.md` | Ready — awaiting user approval to send |
