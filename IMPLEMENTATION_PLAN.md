# خطة التنفيذ المراجعة والمعتمدة — Revised Implementation Roadmap (Phase 0.6)

## 1. الترتيب الزمني لمراحل المشروع (Phased Roadmap)

```text
[X] PHASE 0: Market Research & Competitor Analysis (مكتمل)
[X] PHASE 0.5: Research Validation & Formula Testing (مكتمل)
[X] PHASE 0.6: Final Technical, Legal & Data Quality Audit (مكتمل الآن)
  ⬇️ [بانتظار موافقة المستخدم الصريحة للاعتماد]
[ ] PHASE 1: Product Strategy & Country Architecture (Next.js Setup & Configs)
[ ] PHASE 2: Data Infrastructure & Pricing Engine (API Integration & Memory Cache)
[ ] PHASE 3: UI/UX System & Design Tokens (RTL Mobile First)
[ ] PHASE 4: Financial Calculators Suite (Gold & Zakat Calculators)
[ ] PHASE 5: Historical Data & Verified Charts Archive
[ ] PHASE 6: Technical SEO & Programmatic Pages
[ ] PHASE 7: Database & Persistence Integration (Prisma & PostgreSQL)
[ ] PHASE 8: Trust, E-E-A-T & Monetization Foundation
[ ] PHASE 9: Quality Assurance & Cross-device Testing
[ ] PHASE 10: Production Deployment & Monitoring
```

---

## 2. تفاصيل متطلبات الإصدار الأولي للسوق السعودي (Initial MVP Deliverables)

| المرحلة | التركيز الفني المعتمد | شروط القبول الصارمة |
|---|---|---|
| **PHASE 1 (الهيكل البرمجي)** | تهيئة مشروع Next.js 15 App Router مع TypeScript و Tailwind CSS ودعم RTL كامل، وبناء ملف إعدادات الدول `countries.config.ts`. | دعم إضافة دولة جديدة بملف إعدادات دون المساس بالواجهة، خلو الكود من أي حزم زائدة. |
| **PHASE 2 (محرك البيانات)** | دمج محرك الحسابات الرياضي في `src/lib/engine` مع In-Memory LRU Cache، وعميل استدعاء GoldAPI مع حماية مفاتيح البيئة. | عدم تسريب أي مفاتيح للـ Frontend، وفلترة أي سجل يحمل `isSimulated=true` في بيئة الإنتاج. |
| **PHASE 3 (واجهة المستخدم)** | بناء الصفحة الرئيسية لـ `/sa/` بتصميم مالي أنيق (Navy & Gold)، وبطاقات العيارات (24, 22, 21, 18)، وشارة حالة البيانات (مباشر / مغلق). | درجة أداء Lighthouse $\ge 95$ على الهاتف المحمول، و صفر اهتزاز في الصفحة (CLS = 0). |
| **PHASE 4 (الحاسبات)** | حاسبة الذهب الذكية بالمصنعية والضريبة 15% وحاسبة زكاة الذهب الشرعية بالنصاب الدقيق 85 جرام عيار 24. | تطابق كامل مع حالات الاختبار البرمجية في `tests/verify_pricing_engine.js`. |
| **PHASE 5 (الرسوم والبيانات)** | رسم بياني تفاعلي خفيف وسريع يعتمد فقط على البيانات التاريخية المرخصة والمخزنة فعلياً. | تحميل الرسم البياني في أقل من 200ms دون تأخير تحميل الصفحة. |
| **PHASE 6 (الـ SEO التقني)** | Metadata ديناميكية، OpenGraph، وSchemas معتمدة (Organization, BreadcrumbList, WebSite). | اجتياز أداة Google Rich Results Test بنسبة 100%. |
