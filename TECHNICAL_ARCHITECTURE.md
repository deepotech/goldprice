# المعمارية التقنية المعتمدة للمنصة — Technical Architecture (Approved for Phase 1)

## 1. فلسفة التصميم المعماري للنسخة الأولى (Initial Release Architectural Philosophy)
- **البساطة والموثوقية قبل التعقيد (Simplicity & Reliability First):** 
  - في الإطلاق الأولي للسوق السعودي، تم استبعاد أي مكونات معقدة غير ضرورية (مثل خوادم Redis المستقلة وشبكات الـ Microservices).
  - الاعتماد على **In-Memory Caching (LRU)** مدمج في خادم Next.js، وهو مجاني 100% ويقدم استجابة فائقة السرعة (< 5ms) لكون التحديث يتم مرة واحدة كل 60 ثانية لجميع المستخدمين.
  - الرسوم البيانية التاريخية تعتمد فقط على الأيام المؤكدة المحفوظة في قاعدة بياناتنا أو التي يتيحها عقد الـ API صراحة، تجنباً لعرض رسوم مضللة أو غير مرخصة.

---

## 2. الحزمة البرمجية المعتمدة للإطلاق (Core Production Tech Stack)

```mermaid
graph TB
    subgraph Client [المستخدم - Mobile First RTL]
        RSC[React Server Components - SEO عالي وتحميل فوري]
        CalcUI[Client Components - حاسبة الذهب وحاسبة الزكاة]
        TailwindUI[Tailwind CSS - ألوان Dark Navy و Gold ونظام RTL]
    end

    subgraph Server [خادم Next.js 15 App Router]
        APIRoute[Server Action / API Fetcher]
        MemCache[(In-Memory LRU Cache - مدة الصلاحية 60s)]
        Engine[محرك الحساب والتحقق من الشذوذ]
        TaxEngine[محرك تقييم ضريبة ZATCA الاسترشادية]
    end

    subgraph Storage [طبقة البيانات]
        PrismaORM[Prisma Client ORM]
        PostgreSQL[(قاعدة بيانات PostgreSQL)]
    end

    subgraph Upstream [المصادر الخارجية]
        PrimaryAPI[GoldAPI.io - المصدر الأساسي]
        FallbackAPI[Metals-API / Backup Feed]
    end

    RSC --> APIRoute
    CalcUI --> Engine
    APIRoute --> MemCache
    MemCache -- في حال انتهاء الصلاحية --> Engine
    Engine --> TaxEngine
    Engine --> PrimaryAPI
    PrimaryAPI -- فشل --> FallbackAPI
    Engine --> PrismaORM
    PrismaORM --> PostgreSQL
```

---

## 3. أولويات الإصدار الأولي للمملكة العربية السعودية (Release MVP Priorities)
1. **دقة الأسعار والشفافية التامة:** عرض أسعار جرام الذهب لعيار 24، 22، 21، و 18 بالريال السعودي مع وسم واضح للمصدر وزمن آخر تحديث وحالة السوق (مباشر / مغلق).
2. **حاسبة الذهب الذكية:** إدخال الوزن والعيار والمصنعية مع الفصل الشفاف بين قيمة الذهب الخام وقيمة المصنعية وضريبة القيمة المضافة المقدرة (15% للمشغولات و 0% للسبائك المطابقة).
3. **حاسبة زكاة الذهب الشرعية:** التحقق الدقيق من نصاب 85 جرام عيار 24 مكافئ مع مراعاة الخلاف في حلي الزينة الملبوس.
4. **تجربة جوال فائقة (Mobile-First RTL):** تصفح مريح باللغة العربية دون أي إعلانات تقفز أو تعيق القراءة (Zero CLS).
5. **هندسة الـ SEO:** كود سليم وميتاداتا فريدة وSchemas معتمدة خالية من الـ Spam.
