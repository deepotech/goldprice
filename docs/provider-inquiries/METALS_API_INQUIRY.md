# Licensing Confirmation Inquiry Draft — Metals-API (`metals-api.com`)

**Official Contact Channel:** Submit via the official contact page on `https://metals-api.com/` (Klazify Inc.) *(do not send without user approval)*  
**Plan Evaluated:** **Copper Plan** (`$19.99/month`, 2,500 requests/month, 10-minute updates)

---

**Subject:** Commercial Licensing Confirmation Request — Copper Plan (`$19.99/mo`) for Public Gold Price Website

Hello Metals-API Support Team,

We are evaluating the **Metals-API Copper Plan (`$19.99/month`, 2,500 requests/month)** for an Arabic-first commercial gold price website serving users across Arabic-speaking countries. Before purchasing a subscription, we would like explicit written confirmation on the following points for the **Copper Plan** specifically.

### Our Intended Architecture
- **Scheduled Ingestion:** One backend job queries `XAU/USD` every 30 minutes (~1,584 requests/month including retries), never per visitor.
- **Caching & Persistence:** Results are cached in Redis and historical daily/intraday snapshots are persisted in PostgreSQL to render historical charts.
- **Derived Prices:** We calculate indicative gram and karat prices (`24K`, `22K`, `21K`, `18K`) and convert them into Arab currencies (e.g., `SAR`, `AED`, `EGP`, `MAD`).
- **Delivery & Monetization:** Our Next.js website consumes derived data via internal BFF endpoints (`/api/prices/current`, `/api/prices/history`), protected against third-party scraping/resale. The public website may include advertising and affiliate links.

### Please Confirm (Yes / No for the Copper Plan)
1. Does the **Copper Plan (`$19.99/mo`)** explicitly permit **public commercial display** to unlimited website visitors?
2. Is display on an **advertising- and affiliate-monetized website** permitted?
3. Are **internal Next.js BFF API routes** serving only our own frontend permitted under your non-redistribution/anti-competing-API terms?
4. Is **PostgreSQL persistence** of historical snapshots and displaying **public historical charts** permitted on the Copper Plan?
5. Is displaying **derived gram, karat, and local-currency prices** permitted?
6. May we **retain previously stored historical snapshots** in PostgreSQL if we later cancel the subscription?
7. Are there any **mandatory attribution requirements** (exact text/link) or visitor limits on the Copper Plan?
8. Confirm that the **2,500 requests/month quota** and **10-minute update frequency** apply directly to the Copper Plan.

Thank you for your assistance.

Best regards,  
[Your Name / Gold Price Platform]
