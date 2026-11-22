# مشروع منصة أسعار الذهب العربية — Master Project Plan

## 1. الرؤية والهدف الاستراتيجي (Vision & Mission)
بناء المنصة الرقمية العربية الأولى الأكثر موثوقية وسرعة ودقة لأسعار الذهب والمعادن الثمينة، والتي تجمع بين:
- دقة بيانات الأسواق المالية اللحظية (Spot Gold XAU).
- فهم واقعي لأسواق الصاغة والمجوهرات والسبائك المحلية في الدول العربية.
- تجربة مستخدم مالية فائقة السرعة وخالية من الإعلانات المزعجة المتواجدة لدى المنافسين القدامى.
- بنية تحتية برمجية متقدمة وقابلة للتوسع (Programmatic SEO & Scalable Architecture).

---

## 2. مصفوفة الأدوار والمسؤوليات (Team Personas Matrix)

| الدور | المسؤوليات في المشروع |
|---|---|
| **Senior SEO Strategist** | استراتيجية Programmatic SEO، توزيع نية البحث، بنية الروابط الداخلية، والوقاية من عقوبات المحتوى المكرر |
| **Market Research Analyst** | تحليل المنافسين، دراسة أنماط الطلب في السعودية ودول الخليج ومصر، وتحديد الفجوات التسويقية |
| **Senior Next.js Developer** | بناء معمارية Next.js App Router، تحسين Core Web Vitals، وتطوير الأدوات التفاعلية والحاسبات |
| **UI/UX Designer** | تصميم واجهة مالية حديثة (Fintech Dark Navy & Gold)، دعم كامل لـ RTL وMobile-First |
| **Data Engineer** | هندسة طبقة البيانات، تكامل APIs، التخزين المؤقت (Redis)، واكتشاف الشذوذ السعري (Anomaly Detection) |
| **Technical SEO Specialist** | Structured Data (Schema.org)، Open Graph، خرائط الموقع XML، ومطابقة معايير Google E-E-A-T |

---

## 3. مراحل المشروع (Project Execution Phases)

- [x] **PHASE 0: Market Research & Competitor Analysis** (المرحلة الحالية)
  - فحص بيئة العمل وتجهيز مستودع Git.
  - إعداد مستندات التحليل والبحث والتقييم المعماري.
  - تدقيق المنافسين الفعليين وكلمات البحث وسوق الإطلاق.
- [ ] **PHASE 1: Product Strategy & Country Architecture**
  - اعتماد هيكل الروابط للدول (/sa/، /ae/، إلخ).
  - تحديد مواصفات صفحات العيارات والسبائك والحاسبات.
- [ ] **PHASE 2: Data Infrastructure & Gold Engine**
  - تطوير خوارزميات الحساب (Formula Engine).
  - إعداد التكامل مع API الأساسي والاحتياطي.
  - بناء نظام الـ Cache واكتشاف الشذوذ السعري.
- [ ] **PHASE 3: UI/UX System & Design Tokens**
  - بناء Design System مالي (Dark Navy #0B132B / Gold #D4AF37 / Crisp White).
  - تطوير المكونات التفاعلية والجداول والرسوم البيانية.
- [ ] **PHASE 4: Financial Calculators**
  - حاسبة الذهب بالمصنعية والضريبة.
  - حاسبة زكاة الذهب وفق الضوابط الشرعية والنصاب الدقيق (85 جرام عيار 24).
  - أدوات التحويل (أونصة، تولة، جرام).
- [ ] **PHASE 5: Historical Data & Interactive Charts**
  - جداول بيانات تاريخية (24 ساعة، 7 أيام، 30 يوماً، سنة، الكل).
  - رسوم بيانية خفيفة وسريعة التجاوب (Lightweight Charts).
- [ ] **PHASE 6: Technical SEO & Programmatic Pages**
  - بناء الصفحات الديناميكية والـ Metadata الفريدة.
  - دمج Schemas (Organization, WebSite, FinancialProduct/Dataset عند الملاءمة).
  - خرائط الموقع الديناميكية وBreadcrumbs.
- [ ] **PHASE 7: Core Engineering & Tech Stack**
  - ربط قاعدة البيانات PostgreSQL عبر Prisma ORM.
  - إعداد Redis Caching وRate Limiting.
  - اختبارات الأمان وحماية الـ Endpoints.
- [ ] **PHASE 8: Trust, E-E-A-T & Monetization Setup**
  - صفحات منهجية الاحتساب ومصادر البيانات وسياسة الخصوصية ومن نحن.
  - تجهيز المساحات الإعلانية دون الإضرار بـ Core Web Vitals.
- [ ] **PHASE 9: Quality Assurance & Testing Suite**
  - اختبارات الوحدة لمعادلات الحساب.
  - تدقيق Lighthouse وAccessibility وCross-device responsiveness.
- [ ] **PHASE 10: Production Readiness & Deployment**
  - تجهيز التجهيز النهائي على Cloudflare/Vercel مع بيئة إنتاج آمنة.

---

## 4. مؤشرات الأداء الرئيسية للنجاح (Success Metrics & KPIs)
1. **السرعة والأداء (Performance):** درجة Lighthouse 95+ على الهاتف المحمول لجميع الصفحات الرئيسية، مع LCP < 1.5 ثانية، CLS = 0.
2. **دقة البيانات (Data Accuracy):** نسبة خطأ تسعيري 0% وهامش تأخير لا يتعدى 60 ثانية أثناء ساعات عمل البورصات العالمية.
3. **التصدر في محركات البحث (SEO Authority):** الدخول إلى الصفحة الأولى في Google خلال 3-6 أشهر للكلمات المفتاحية الأساسية مثل "سعر الذهب اليوم في السعودية" و"حاسبة الذهب".
4. **معدل الارتداد (Bounce Rate):** أقل من 40% مقارنة بالمنافسين الذين يتجاوز معدل ارتدادهم 65% بسبب سوء الواجهة والإعلانات المزعجة.
