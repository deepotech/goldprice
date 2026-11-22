# هيكل المجلدات والملفات المعتمد — Project Structure

```text
c:\Users\HP\Desktop\Gold Price Platform\
├── src/
│   ├── app/                                 ⬅️ مسارات Next.js App Router
│   │   ├── globals.css                      ⬅️ أنماط Tailwind وتنسيقات RTL والخط العربي
│   │   ├── layout.tsx                       ⬅️ الغلاف الرئيسي، وسوم SEO، ووسم البيانات التجريبية
│   │   ├── loading.tsx                      ⬅️ مؤشر التحميل المتناسق
│   │   ├── error.tsx                        ⬅️ شاشة معالجة الأخطاء
│   │   ├── not-found.tsx                    ⬅️ شاشة 404
│   │   ├── page.tsx                         ⬅️ مسار الجذر المحول تلقائياً إلى /sa
│   │   ├── robots.ts                        ⬅️ ملف robots.txt الديناميكي
│   │   ├── sitemap.ts                       ⬅️ خريطة الموقع XML المعتمدة
│   │   └── sa/                              ⬅️ مسارات المملكة العربية السعودية
│   │       └── page.tsx                     ⬅️ صفحة أسعار الذهب اليوم بالسعودية (MVP)
│   ├── components/                          ⬅️ مكونات واجهة المستخدم
│   │   ├── common/
│   │   │   └── SimulatedDataBadge.tsx       ⬅️ شارة تنبيه بيانات المحاكاة التجريبية
│   │   ├── layout/
│   │   │   ├── Header.tsx                   ⬅️ ترويسة الموقع مع مؤشر السوق السعودي
│   │   │   └── Footer.tsx                   ⬅️ تذييل الموقع والروابط القانونية والتنظيمية
│   │   └── seo/
│   │       └── JsonLd.tsx                   ⬅️ وسوم البيانات المنظمة (Organization, WebSite)
│   ├── config/
│   │   └── countries.config.ts              ⬅️ إعدادات الدول، العملات، الضرائب، وسعر الصرف
│   ├── domain/
│   │   └── pricing/                         ⬅️ منطق النطاق المالي والرياضي النقي
│   │       ├── types.ts                     ⬅️ واجهات الأنواع (Spot, Carat, Tax, Retail)
│   │       ├── calculator.ts                ⬅️ دوال الحسابات الرياضية الصافية
│   │       └── fixtures.ts                  ⬅️ بيانات الاختبار والمحاكاة التجريبية للتطوير
│   ├── lib/
│   │   └── cache/                           ⬅️ تجريد التخزين المؤقت
│   │       ├── types.ts                     ⬅️ عقد ICacheAdapter
│   │       └── in-memory-cache.ts           ⬅️ محول ذاكرة السيرفر المحلية مع TTL
│   └── providers/                           ⬅️ تجريد ومحولات مزودي الأسعار
│       ├── types.ts                         ⬅️ عقد IGoldPriceProvider
│       ├── gold-api.provider.ts             ⬅️ عميل مزود GoldAPI.io الخادم فقط
│       └── metals-api.provider.ts           ⬅️ عميل مزود Metals-API الاحتياطي
├── tests/                                   ⬅️ حزم اختبارات الوحدة والحالات الاستثنائية
│   ├── country_config.test.ts               ⬅️ اختبارات إعدادات الدول والعملات
│   ├── pricing_domain.test.ts               ⬅️ اختبارات الحسابات الرياضية والضرائب
│   ├── cache_adapter.test.ts                ⬅️ اختبارات التخزين المؤقت والـ TTL
│   ├── data_isolation.test.ts               ⬅️ اختبارات عزل البيانات الوهمية
│   └── verify_pricing_engine.js             ⬅️ سكريبت التحقق المستقل من Phase 0.6
├── package.json                             ⬅️ حزم المشروع والتبعيات المعتمدة
├── tsconfig.json                            ⬅️ تكوين TypeScript الصارم (Strict Mode)
├── tailwind.config.ts                       ⬅️ رموز الهوية البصرية (Fintech Dark Navy & Gold)
├── postcss.config.mjs                       ⬅️ تكوين معالجة الـ CSS
└── vitest.config.ts                         ⬅️ تكوين بيئة اختبارات Vitest
```
