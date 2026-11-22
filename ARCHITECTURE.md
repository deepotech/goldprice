# وثيقة المعمارية البرمجية للمنصة — Platform Architecture (Phase 1)

## 1. التوجه المعماري العام (Overall Architectural Direction)
منصة أسعار الذهب العربية مصممة بمعمارية طبقية حديثة تعتمد على مبدأ فصل المسؤوليات (Separation of Concerns)، بحيث تكون خوارزميات الحساب المالي والضرائب مستقلة تماماً عن إطار العرض ومكونات واجهة المستخدم (UI Components).

```mermaid
graph TD
    subgraph Presentation [طبقة العرض والواجهات - Next.js 15]
        AppRouter[App Router: /sa, /robots.txt, /sitemap.xml]
        RSC[React Server Components - SSR]
        SharedUI[Header, Footer, Layout, Badges]
    end

    subgraph Domain [طبقة المنطق المالي والرياضي - Pure TypeScript]
        PricingCalc[محرك حساب الأسعار والعيارات]
        VatEngine[محرك تقييم ضرائب ZATCA]
        CountryConf[إعدادات الدول والعملات الموحدة]
    end

    subgraph DataAccess [طبقة البيانات والمصادر]
        CacheLayer[In-Memory Cache Adapter with TTL]
        ProviderInterface[واجهة مزودي الأسعار IGoldPriceProvider]
        GoldAPIClient[عميل GoldAPI.io الخادم فقط]
        MetalsClient[عميل Metals-API الاحتياطي]
    end

    AppRouter --> RSC
    RSC --> SharedUI
    RSC --> PricingCalc
    PricingCalc --> VatEngine
    PricingCalc --> CountryConf
    RSC --> CacheLayer
    CacheLayer --> ProviderInterface
    ProviderInterface --> GoldAPIClient
    ProviderInterface --> MetalsClient
```

---

## 2. الطبقات الرئيسية في النظام (Core System Layers)

### 1. طبقة النطاق والحساب (Domain Layer - `src/domain/pricing/`):
- **المسؤولية:** منطق نقي (Pure Functions) لحساب أسعار العيارات، تحويل الأونصة الترويسية، وتقييم أوعية ضريبة القيمة المضافة.
- **القاعدة الصارمة:** لا تحتوي على أي كود React، أو hooks، أو استدعاءات شبكية مباشرة؛ مما يتيح اختبارها بنسبة 100% في عزل كامل.

### 2. طبقة إعدادات الدول (Configuration Layer - `src/config/`):
- **المسؤولية:** تحديد العملات، أسعار الصرف المربوطة، العيارات المفضلة، اللوائح الضريبية، والنصوص الاسترشادية لكل دولة عبر هيكل قابل للتوسع بسهولة.

### 3. طبقة مزودي البيانات (Data Providers Layer - `src/providers/`):
- **المسؤولية:** تعريف عقود موحدة لجلب أسعار الذهب اللحظية من المزودات الخارجية مع إبقاء كافة المفاتيح في خادم السيرفر (`Server-Side Only`).

### 4. طبقة التخزين المؤقت (Caching Layer - `src/lib/cache/`):
- **المسؤولية:** واجهة موحدة `ICacheAdapter` تسمح بتخزين البيانات في ذاكرة خادم Node.js محلياً مع دعم الترقية المستقبلية لخادم Redis دون تغيير كود التطبيق.

### 5. طبقة العرض والـ SEO (Presentation & SEO Layer - `src/app/`, `src/components/`):
- **المسؤولية:** واجهة مستخدم متجاوبة موجهة للهواتف الذكية باللغة العربية (RTL-First)، مع تطبيق وسوم JSON-LD وخريطة الموقع وملف robots.txt.
