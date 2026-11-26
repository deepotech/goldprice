# خطة التنفيذ المراجعة والمعتمدة — Revised Implementation Roadmap

## 1. الترتيب الزمني لمراحل المشروع (Phased Roadmap)

```text
[X] PHASE 0: Market Research & Competitor Analysis (مكتمل)
[X] PHASE 0.5: Research Validation & Formula Testing (مكتمل)
[X] PHASE 0.6: Final Technical, Legal & Data Quality Audit (مكتمل)
[X] PHASE 1: Product Strategy & Country Architecture (Next.js Setup & Configs) (مكتمل)
[X] PHASE 2: Data Infrastructure & Pricing Engine (API Integration & Memory Cache) (مكتمل)
[X] PHASE 3: Persistent Database & Data Infrastructure (Prisma & PostgreSQL Schema) (مكتمل)
[X] PHASE 3.1: Real Infrastructure Integration Audit (مكتمل)
[X] PHASE 3.2: Production Simulation Guard & API Security Hardening (مكتمل)
[X] PHASE 4: Frontend, User Experience & SEO Product Interface (مكتمل)
[X] PHASE 4.1: Frontend Acceptance, Financial Logic & SEO Audit (مكتمل)
[X] PHASE 5: Live Data Provider Integration & Production Readiness (مكتمل برمجياً ومعمارياً)
[X] PHASE 5.1: Final Verification & Infrastructure Readiness (مكتمل — جاهز لبيئة التجريب Staging)
[X] PHASE 5.2: Staging Infrastructure Setup & Real Integration Tests (مكتمل معمارياً واختبارياً — محظور الربط الخارجي لغياب بيانات الاعتماد)
[X] PHASE 5.2.1: Supabase Pre-Migration Audit (قاعدة بيانات Staging نظيفة ومعزولة — READY FOR MIGRATION)
[X] PHASE 5.2.2: Initial Prisma Migration Deployed to Staging (المخطط مُهيَّأ — 5 جداول، 19 فهرساً، متحقق)
[X] PHASE 5.2.3: Real PostgreSQL Repository Integration Tests (30 اختباراً حقيقياً ناجحاً أمام Supabase Staging + 262/262 إجمالاً)
[X] PHASE 5.2.4: Real Redis Integration & Cache Verification (15 اختباراً حقيقياً ناجحاً أمام Upstash Redis + 277/277 إجمالاً)
[X] PHASE 5.2.5: Redis Safety, Test Integrity & Git Finalization (تأمين clearNamespace بدون FLUSHDB + 280/280 اختباراً + حفظ محلي في Git)
[X] PHASE 5.3.0: Provider Commercial Licensing & API Terms Verification (توثيق تراخيص GoldAPI و Metals-API — بانتظار التأكيدات الكتابية والاشتراك)
[X] PHASE 5.3.0.1: Arabic Gold Market Expansion & Low-Cost Provider Research (تغطية 14+ سوقاً عربياً — بنية Option D الهجينة ~$46.65/mo)
[X] PHASE 5.3.0.2: Free Gold & FX Data Sources Discovery and Commercial Licensing Audit (قرار: PARTIALLY FREE STACK — FX مجاني عبر Frankfurter v2 + الذهب الحي يتطلب اشتراكاً ~$33.32/mo)
[X] PHASE 5.3.0.3: Final Verification of Free Gold and FX Sources (تأكيد فصل رخصة MIT عن بيانات البنوك، استبعاد FRED/Alpha Vantage، وحسابات Metals-API Bronze)
[X] PHASE 5.3.0.4: Final Cost Optimization & Free Gold Alternatives (أرخص خيار قانوني تحت $20/mo: Metals-API Copper $19.99/mo أو MetalpriceAPI Basic $144/yr + FX مجاني)
[X] PHASE 5.3.0.5: Provider Written Licensing Confirmation (قرار: NO-GO حتى استلام التأكيدات الكتابية — إعداد 3 مسودات مراسلة رسمية)
[X] PHASE 5.3.1: gold-api.com Provider Integration (GoldApiComProvider مع محاكاة 100% — 295/295 اختباراً)
[X] PHASE 5.3.2: Live Staging Verification — gold-api.com (تحقق حي مضبوط — 0 كتابات دائمة في PostgreSQL)
[X] PHASE 5.3.3: Multi-Currency FX Provider Integration (ExchangeRate-API Open Access — 21 عملة عربية — 318/318 اختباراً — 0 كتابات دائمة)
[ ] PHASE 6: Production Infrastructure & Real Services Verification (PostgreSQL & Redis Live)
[ ] PHASE 7: Advanced SEO & Content Expansion
[ ] PHASE 8: Production Deployment, Monitoring & Alerting
```

---

## 2. تفاصيل متطلبات المراحل المنفذة

| المرحلة | التركيز الفني المعتمد | حالة التنفيذ |
|---|---|---|
| **PHASE 1 (الهيكل البرمجي)** | تهيئة مشروع Next.js App Router مع TypeScript و Tailwind CSS ودعم RTL كامل، وبناء ملف إعدادات الدول `countries.config.ts`. | **مكتمل** (18 اختباراً ناجحاً) |
| **PHASE 2 (محرك البيانات)** | دمج محرك الحسابات الرياضي المستقل في `src/domain/pricing/engine.ts` مع In-Memory LRU Cache، وعزل الحسابات عن العرض. | **مكتمل** (109 اختبارات ناجحة) |
| **PHASE 3 (البنية الدائمة)** | بناء مخطط Prisma لـ PostgreSQL ومحول Redis للكاش ومسارات الـ API الأربعة. | **مكتمل** (139 اختباراً ناجحاً) |
| **PHASE 3.1 (تدقيق البنية)** | تدقيق شامل مستقل لحالة اتصال البنية التحتية الدائمة وتوثيق المعوقات الحقيقية. | **مكتمل** (139 اختباراً ناجحاً) |
| **PHASE 3.2 (تحصين الحماية)** | منع معلمات المحاكاة في بيئة الإنتاج (`simulate=true`) على كافة المسارات وفي خدمة التسعير. | **مكتمل** (162 اختباراً ناجحاً) |
| **PHASE 4 (الواجهة والـ SEO)** | واجهة متكاملة للسوق السعودي RTL للجوال والديسكتوب، حاسبة الذهب بالمصنعية والضريبة، حاسبة فارق البيع والشراء، حاسبة الزكاة الفقهية، السجل التاريخي الآمن، الصفحات المؤسسية، وSEO وبيانات Schema.org. | **مكتمل** (183 اختباراً ناجحاً) |
| **PHASE 4.1 (تدقيق القبول)** | تدقيق شامل لضريبة ZATCA، حاسبة الزكاة، خريطة الموقع الكنسية، والتحقق البصري للجوال بـ 7 مقاسات شاشات. | **مكتمل** (187 اختباراً ناجحاً) |
| **PHASE 5 (المزودات والجاهزية)** | التحقق القانوني من تراخيص المزودين، محولات GoldAPI و Metals-API المتينة، خط استيعاب الأسعار الحية الـ 11 مرحلة، مستودعات التخزين الدائمة الـ 5، والتحصين الأمني. | **مكتمل برمجياً واختبارياً** (210 اختبارات ناجحة / جاهز للـ Staging) |
| **PHASE 5.1 (التحقق والجاهزية)** | التحقق المستقل من Git وبوابات الجودة الخمسة المستقلة وتدقيق التراخيص والمحولات والصلابة. | **مكتمل** (PHASE 5 READY FOR STAGING) |
| **PHASE 5.2 (تكامل بيئة التجريب)** | معمارية عزل بيئة Staging، فضاء تسمية الكاش `staging:`، وحراس منع المحاكاة، والتحقق الآمن من خط الاستيعاب. | **مكتمل معمارياً واختبارياً** (232 اختباراً ناجحاً / PHASE 5.2 BLOCKED لغياب الخدمات الخارجية) |
| **PHASE 5.3.1 (تكامل gold-api.com)** | دمج `gold-api.com` كمزود أساسي عبر `GoldApiComProvider`، متغير `GOLD_API_COM_API_KEY`، وبوابة منع التخزين الدائم في PostgreSQL حتى التأكيد الكتابي. | **مكتمل تقنياً ومختبر بالمحاكاة** (295/295 اختباراً، 0 طلبات حية، بانتظار التأكيد الكتابي للتخزين التاريخي) |
| **PHASE 5.3.2 (التحقق الحي في Staging)** | تحقق حي مضبوط (طلبان حيان فقط) ضد `api.gold-api.com/price/XAU` و BFF المحلي (`200 OK`, `LIVE`) مع تأكيد `0` كتابات دائمة في PostgreSQL. | **مكتمل ومجتاز في Staging** (295/295 اختباراً؛ بانتظار التأكيد الكتابي للترخيص قبل الإنتاج) |
| **PHASE 5.3.3 (تكامل FX متعدد العملات)** | دمج ExchangeRate-API Open Access كمزود أسعار الصرف الأساسي (بلا مفتاح API)، تغطية 21 عملة عربية، `FxService` بكاش مركزي وتجميع الطلبات المتزامنة، تمديد محرك التسعير للعملات المتعددة، إضافة تعزيز الإسناد الإلزامي، Frankfurter معطّل (ترخيص غير محقق). | **مكتمل ومجتاز في Staging** (318/318 اختباراً — 23 ملف اختبار — 0 كتابات دائمة في PostgreSQL) |
