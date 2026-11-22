# مخطط قاعدة البيانات وهندسة العلاقات — Database Schema

## 1. التوجه المعماري (Architectural Overview)
- **محرك قاعدة البيانات:** PostgreSQL 16+
- **طبقة التعامل مع البيانات (ORM):** Prisma ORM أو Kysely للسرعة الفائقة.
- **التصميم:** مُهيكل لدعم الملايين من نقاط البيانات التاريخية مع توفير سرعة استعلام (Read Latency) تقل عن 5ms للصفحات الأكثر طلباً عبر الفهارس المخصصة (Compound Indexes) وطبقة Redis المؤقتة.

---

## 2. مخطط Prisma المعتمد (`schema.prisma`)

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// ----------------------------------------------------
// 1. إعدادات الدول والعملات والضرائب
// ----------------------------------------------------
model Country {
  code                  String         @id @db.VarChar(5) // "sa", "ae", "kw", "eg"
  nameAr                String         @db.VarChar(100)  // "المملكة العربية السعودية"
  nameEn                String         @db.VarChar(100)  // "Saudi Arabia"
  currencyCode          String         @db.VarChar(5)   // "SAR"
  currencySymbol        String         @db.VarChar(10)  // "ر.س"
  exchangeRateToUSD     Decimal        @db.Decimal(12, 6) // 3.750000
  isRateFixed           Boolean        @default(true)   // ثابت مقابل الدولار أم معوم
  vatBullionPercent     Decimal        @default(0.0) @db.Decimal(5, 2) // 0% للسبائك
  vatJewelleryPercent   Decimal        @default(15.0) @db.Decimal(5, 2) // 15% للمشغولات
  isActive              Boolean        @default(true)
  createdAt             DateTime       @default(now())
  updatedAt             DateTime       @updatedAt

  caratPrices           CaratPrice[]
  bullionProducts       BullionProduct[]
  cities                City[]
  historicalTicks       PriceHistoryTick[]

  @@map("countries")
}

// ----------------------------------------------------
// 2. الأسعار العالمية اللحظية (Spot Gold XAU)
// ----------------------------------------------------
model SpotPrice {
  id                    String         @id @default(uuid())
  symbol                String         @default("XAU") @db.VarChar(10) // "XAU"
  priceUSD              Decimal        @db.Decimal(12, 4) // e.g. 2715.4500
  source                String         @db.VarChar(50)  // "GoldAPI", "MetalsAPI"
  fetchedAt             DateTime       @default(now())
  status                String         @db.VarChar(20)  // "LIVE", "FALLBACK", "STALE"
  latencyMs             Int?

  @@index([symbol, fetchedAt(sort: Desc)])
  @@map("spot_prices")
}

// ----------------------------------------------------
// 3. أحدث أسعار العيارات لكل دولة (Cached Current Rates)
// ----------------------------------------------------
model CaratPrice {
  id                    String         @id @default(uuid())
  countryCode           String         @db.VarChar(5)
  carat                 Int            // 24, 22, 21, 18, 14
  priceLocal            Decimal        @db.Decimal(12, 4) // السعر بالعملة المحلية
  priceUSD              Decimal        @db.Decimal(12, 4)
  change24h             Decimal?       @db.Decimal(8, 4)
  changePercent24h      Decimal?       @db.Decimal(6, 2)
  high24h               Decimal?       @db.Decimal(12, 4)
  low24h                Decimal?       @db.Decimal(12, 4)
  updatedAt             DateTime       @default(now())

  country               Country        @relation(fields: [countryCode], references: [code], onDelete: Cascade)

  @@unique([countryCode, carat])
  @@index([countryCode])
  @@map("carat_prices")
}

// ----------------------------------------------------
// 4. الأرشيف وسجل الأسعار التاريخية (OHLCV / Time-Series)
// ----------------------------------------------------
model PriceHistoryTick {
  id                    BigInt         @id @default(autoincrement())
  countryCode           String         @db.VarChar(5)
  carat                 Int            // 24, 21, 18
  open                  Decimal        @db.Decimal(12, 4)
  high                  Decimal        @db.Decimal(12, 4)
  low                   Decimal        @db.Decimal(12, 4)
  close                 Decimal        @db.Decimal(12, 4)
  recordedAt            DateTime       @db.Date // التاريخ اليومي للأرشفة
  timestamp             DateTime       @default(now())

  country               Country        @relation(fields: [countryCode], references: [code], onDelete: Cascade)

  @@unique([countryCode, carat, recordedAt])
  @@index([countryCode, carat, recordedAt(sort: Desc)])
  @@map("price_history_ticks")
}

// ----------------------------------------------------
// 5. كتالوج السبائك والمسكوكات الرسمية (Bullion & Coins)
// ----------------------------------------------------
model BullionProduct {
  id                    String         @id @default(uuid())
  countryCode           String         @db.VarChar(5)
  nameAr                String         @db.VarChar(150) // "سبيكة ذهب 10 جرام عيار 24"
  weightGrams           Decimal        @db.Decimal(10, 4) // 10.0000
  carat                 Int            @default(24)
  purityPercent         Decimal        @default(99.99) @db.Decimal(5, 2)
  baseMakingCharge      Decimal        @db.Decimal(8, 2) // متوسط المصنعية التقديرية
  isExemptVat           Boolean        @default(true)   // معفاة من الضريبة (0%)
  popularBrands         String[]       // ["SAM", "PAMP", "Valcambi", "ديوان الذهب"]
  displayOrder          Int            @default(0)

  country               Country        @relation(fields: [countryCode], references: [code], onDelete: Cascade)

  @@index([countryCode, weightGrams])
  @@map("bullion_products")
}

// ----------------------------------------------------
// 6. مدن وأسواق الصاغة المحلية (City Pages with Real Value)
// ----------------------------------------------------
model City {
  id                    String         @id @default(uuid())
  countryCode           String         @db.VarChar(5)
  slug                  String         @db.VarChar(50)  // "riyadh", "jeddah"
  nameAr                String         @db.VarChar(100) // "الرياض"
  nameEn                String         @db.VarChar(100) // "Riyadh"
  popularSouqs          Json           // أسماء أسواق الصاغة ومواقعها وتفاصيلها
  averageMakingCharge21 Decimal        @db.Decimal(8, 2) // متوسط مصنعية عيار 21 في أسواق المدينة
  guideContentAr        String         @db.Text         // محتوى حصري ودليل التسوق للمدينة
  isActive              Boolean        @default(true)

  country               Country        @relation(fields: [countryCode], references: [code], onDelete: Cascade)

  @@unique([countryCode, slug])
  @@map("cities")
}

// ----------------------------------------------------
// 7. سجل التحقق والشذوذ السعري (Audit & Anomaly Detection)
// ----------------------------------------------------
model AnomalyLog {
  id                    String         @id @default(uuid())
  source                String         @db.VarChar(50)
  attemptedPriceUSD     Decimal        @db.Decimal(12, 4)
  lastKnownPriceUSD     Decimal        @db.Decimal(12, 4)
  deviationPercent      Decimal        @db.Decimal(6, 2)
  reason                String         @db.VarChar(255)
  actionTaken           String         @db.VarChar(100) // "REJECTED_ALERT_SENT", "FALLBACK_TRIGGERED"
  createdAt             DateTime       @default(now())

  @@map("anomaly_logs")
}
```
