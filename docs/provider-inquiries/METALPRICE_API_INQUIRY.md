# Licensing Confirmation Inquiry Draft — MetalpriceAPI (`metalpriceapi.com`)

**Official Contact Channel:** Submit via the official contact/support page on `https://metalpriceapi.com/` (Lyker Labs LLC) *(do not send without user approval)*  
**Plan Evaluated:** **Basic Plan** (`$12/month` billed annually at `$144/year`, 10,000 requests/month, 10-minute updates)

---

**Subject:** Commercial Licensing Confirmation Request — Basic Plan for Public Arabic Gold Price Website

Hello MetalpriceAPI Team (Lyker Labs LLC),

We are evaluating the **MetalpriceAPI Basic Plan** (10,000 requests/month, 10-minute updates) for an Arabic-first commercial gold price website targeting Arabic-speaking countries. Before purchasing an annual or monthly subscription, please confirm the following licensing details for the **Basic Plan**.

### Our Intended Architecture
- **Scheduled Ingestion:** One centralized backend worker polls `XAU/USD` every 15 minutes (~3,168 requests/month including retries), never per visitor.
- **Caching & Storage:** Responses are cached in Redis and historical snapshots are stored in PostgreSQL for historical charts.
- **Derived Calculations:** We compute indicative gram and karat prices (`24K`, `22K`, `21K`, `18K`) and convert them into Arab local currencies (`SAR`, `AED`, `EGP`, `MAD`, etc.).
- **Delivery & Monetization:** Our Next.js website fetches derived data through internal BFF routes (`/api/prices/*`), with rate-limiting and no public raw API redistribution. The public website may use advertising and affiliate links.

### Please Confirm (Yes / No for the Basic Plan)
1. Does the **Basic Plan** explicitly permit **commercial public display** to unlimited website visitors?
2. Is display on an **advertising- and affiliate-monetized website** permitted?
3. Are **internal Next.js BFF endpoints** serving our own frontend permitted without violating redistribution clauses?
4. Is **permanent PostgreSQL storage** of historical snapshots and displaying **historical charts** permitted on the Basic Plan?
5. Is displaying **derived gram, karat, and local-currency prices** permitted?
6. Since your terms tie commercial use to an active paid subscription, **what happens to previously stored PostgreSQL snapshots if we cancel**? Must they be deleted?
7. Are there any **mandatory attribution requirements** (exact text/link)?
8. What is the exact **monthly billing price** for the Basic Plan (without annual commitment), and are there any polling restrictions within the 10,000 requests/month quota?

Thank you for your written confirmation.

Best regards,  
[Your Name / Gold Price Platform]
