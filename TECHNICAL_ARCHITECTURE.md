# المعمارية التقنية للمنصة — Technical Architecture

## 1. حزمة التكنولوجيا المختارة (The Modern Tech Stack)

```mermaid
graph TB
    subgraph Frontend [واجهة المستخدم - Next.js 15 App Router]
        RSC[React Server Components - SEO & Data Rendering]
        CC[Interactive Client Components - Calculators & Charts]
        Tailwind[Tailwind CSS - RTL & Design Tokens]
        Lucide[Lucide Icons & Accessible UI]
    end

    subgraph Backend [المعالجة والـ API Routes]
        Routes[Next.js Server Actions & API Handlers]
        Zod[Zod Validation Layer]
        FormulaEngine[Gold & Zakat Mathematical Engines]
    end

    subgraph DataLayer [إدارة البيانات والحماية]
        Redis[Redis / Memory Cache Layer]
        Prisma[Prisma ORM Layer]
        Postgres[(PostgreSQL 16 Database)]
        AnomalyWorker[Anomaly Detection & Sync Worker]
    end

    subgraph ExternalAPIs [المصادر الخارجية]
        GoldAPI[Primary: GoldAPI.io]
        MetalsAPI[Backup: Metals-API]
    end

    RSC --> Routes
    CC --> Routes
    Routes --> Zod
    Zod --> FormulaEngine
    FormulaEngine --> Redis
    Redis --> Prisma
    Prisma --> Postgres
    AnomalyWorker --> GoldAPI
    AnomalyWorker --> MetalsAPI
    AnomalyWorker --> Redis
```

---

## 2. تفاصيل الحزمة البرمجية وأسباب الاختيار (Technology Justifications)

1. **Next.js 15 (App Router):**
   - **السبب:** أعلى أداء ممكن لـ SEO و Core Web Vitals؛ توليد صفحات هجينة تجمع بين Server-Side Rendering (SSR) للأسعار الفورية و Incremental Static Regeneration (ISR) لصفحات المعرفة والأدوات.
2. **TypeScript:**
   - **السبب:** ضمان أمان الأنواع البرمجية (Type Safety) بنسبة 100% خاصة في حسابات العملات والأوزان والعيارات لتجنب أي أخطاء حسابية أو تحويلات غير صحيحة.
3. **Tailwind CSS (RTL First):**
   - **السبب:** تصميم متجاوب فائق السرعة وخفيف الحجم، يدعم القراءة من اليمين إلى اليسار (dir="rtl") بشكل أصيل، مع بناء Design Tokens تعكس هوية مالية راقية (Fintech Navy & Gold).
4. **PostgreSQL + Prisma ORM:**
   - **السبب:** محرك قواعد بيانات علائقي فائق الموثوقية لحفظ السلاسل الزمنية (Time-Series) والأسعار التاريخية، مع استعلامات مفهرسة تضمن سرعة استجابة لا تتعدى بضعة أجزاء من الثانية.
5. **Redis / In-Memory Cache:**
   - **السبب:** تخزين الأسعار الفورية اللحظية لمدة 60 ثانية، مما يقلل الحمل على قاعدة البيانات ومزودي الـ API بنسبة تزيد عن 98%.
6. **Zod:**
   - **السبب:** فحص وتدقيق كل المدخلات القادمة من المستخدم في الحاسبات (الأوزان، العيارات، المصنعية) ومنع أي هجمات حقن أو أرقام سالبة غير منطقية.
7. **Lightweight Financial Charts:**
   - **السبب:** رسوم بيانية خفيفة جداً وسريعة التحميل على الهواتف الذكية دون التسبب في تأخير الـ LCP أو CLS.

---

## 3. هوية التصميم ونظام الألوان (Design Tokens)

صُممت المنصة بهوية مالية معاصرة (Fintech Aesthetic):
- **الخلفية والعمق الرئيسي (Deep Navy):** `#0B132B` (يمنح شعوراً بالثقة المالية والاستقرار).
- **الذهب الأساسي (Premium Gold):** `#D4AF37` (يستخدم للمؤشرات والرسوم والعناصر التفاعلية).
- **الذهب الفاتح / التأكيد (Accent Soft Gold):** `#F3E5AB` (للبطاقات المميزة والنصوص المؤكدة).
- **الخلفية الفاتحة (Crisp Light Background):** `#F8FAFC` (للقراءة الواضحة وسهولة التصفح في وضع النهار).
- **الخطوط العربية (Typography):** خطوط عربية مالية حديثة (مثل `IBM Plex Sans Arabic` أو `Tajawal`) تتميز بالوضوح الفائق للأرقام والجداول والنسب المئوية.

---

## 4. إرشادات الأمان وحماية الأداء (Security & Performance Protocols)
1. **حماية مفاتيح الـ API (Zero Exposure):**
   - كافة مفاتيح الـ API تُخزن حصراً في متغيرات البيئة السرية (`.env.production`) وتُستدعى في الـ Server-Side فقط؛ لا يتسرب أي مفتاح للـ Frontend إطلاقاً.
2. **عناوين الأمان (Security Headers):**
   - تفعيل `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
3. **معدل استهلاك الـ API (Rate Limiting):**
   - تحديد سقف الاستدعاء لكل IP (مثال: 60 طلب / دقيقة لكل مستخدم) لمنع محاولات كشط البيانات الضارة (Scraping abuse).
