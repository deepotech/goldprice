# Licensing Confirmation Inquiry Draft — Gold-API (`gold-api.com`)

**Official Contact Channel:** Submit via the official contact/support channel on `https://gold-api.com/` *(do not send without user approval; exact email address to be verified from `https://gold-api.com/` contact page)*  
**Plans Evaluated:** Free (`$0/month`) and Pro (`$10/month`)

---

**Subject:** Commercial Licensing & Architecture Confirmation Request — Arabic Gold Price Website (`gold-api.com` Free / Pro)

Hello Gold-API Team,

We are building an Arabic-first informational gold price website targeting users across Arabic-speaking countries. Before integrating your API (`https://api.gold-api.com`), we would like written confirmation of your licensing terms for both the **Free (`$0/mo`)** and **Pro (`$10/mo`)** plans.

### Our Intended Architecture
- **Ingestion:** Our backend server fetches `XAU/USD` spot prices on a scheduled interval (every 15–30 minutes), never once per visitor.
- **Caching & Storage:** Responses are cached in Redis and historical snapshots are stored in PostgreSQL for historical price charts.
- **Derived Calculations:** Our engine computes indicative prices per gram and by karat (`24K`, `22K`, `21K`, `18K`) and converts them into Arab local currencies (e.g., `SAR`, `AED`, `EGP`, `MAD`).
- **Delivery & Monetization:** Our Next.js frontend reads derived prices via internal Next.js BFF API routes (`/api/prices/current`, `/api/prices/history`), with rate-limiting and no raw upstream feed resale. The website is free to the public and may display advertisements and affiliate links.

### Please Confirm (Yes / No for Free vs. Pro)
1. Is **commercial public display** of `XAU/USD` to unlimited website visitors permitted on the **Free** plan? On the **Pro** plan?
2. Is operating on an **advertising- and affiliate-monetized public website** permitted on Free and Pro?
3. Are our **internal BFF API routes** (`/api/prices/*` serving only our own frontend) permitted without violating redistribution rules?
4. Is **Redis caching** (15–30 min TTL) and **permanent PostgreSQL storage** of historical snapshots permitted?
5. Is displaying **historical charts** built from stored PostgreSQL snapshots permitted?
6. Is displaying **derived gram, karat (`24K/22K/21K/18K`), and converted local-currency prices** permitted?
7. What are the **retention rights** for previously stored PostgreSQL snapshots if we cancel or downgrade a Pro subscription?
8. Are there any **attribution requirements** (exact text or link) or **acceptable polling limits** on Free vs. Pro?
9. What is the **upstream provenance** of your `XAU` spot data, and does our use require any separate third-party (e.g., LBMA/ICE) license?

Thank you for your time and written clarification.

Best regards,  
[Your Name / Gold Price Platform]
