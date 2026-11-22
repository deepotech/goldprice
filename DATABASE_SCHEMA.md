# مخطط قاعدة البيانات المحدث والمطابق للتدقيق — Database Schema (Audited & Validated)

## 1. التوجه المعماري (Architectural Overview)
- **محرك قاعدة البيانات:** PostgreSQL 16+
- **طبقة التعامل مع البيانات (ORM):** Prisma ORM
- **المعايير المعتمدة في النسخة المحدثة (Phase 0.5):**
  1. **عزل صارم للبيانات التجريبية:** إضافة حقل `isSimulated` و `environment` لمنع اختلاط أي بيانات تطوير مع أسعار الإنتاج الحقيقية.
  2. **قدرة كاملة على إعادة بناء التاريخ المالي (Full Historical Auditability):** كل سعر تاريخي يسجل أصل الأونصة بالدولار وسعر الصرف اللحظي والمصدر وحالة السوق.
  3. **مراقبة صحة المزودين (API Health & Freshness Tracking):** رصد مستمر لحالة الـ APIs وأزمنة الاستجابة وتاريخ آخر مزامنة ناجحة.

---

## 2. مخطط Prisma المعتمد المحدث (`schema.prisma`)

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
  vatBullionPercent     Decimal        @default(0.0) @db.Decimal(5, 2) // 0% للسبائك الاستثمارية (نقاء >= 99%)
  vatJewelleryPercent   Decimal        @default(15.0) @db.Decimal(5, 2) // 15% للمشغولات والمجوهرات
  isActive              Boolean        @default(true)
  createdAt             DateTime       @default(now())
  updatedAt             DateTime       @updatedAt

  caratPrices           CaratPrice[]
  bullionProducts       BullionProduct[]
  cities                City[]
  historicalTicks       PriceHistoryTick[]
  exchangeRates         ExchangeRateHistory[]

  @@map("countries")
}

// ----------------------------------------------------
// 2. الأسعار العالمية اللحظية (Spot Gold XAU) مع العزل التجريبي
// ----------------------------------------------------
model SpotPrice {
  id                    String         @id @default(uuid())
  symbol                String         @default("XAU") @db.VarChar(10) // "XAU"
  priceUSD              Decimal        @db.Decimal(12, 4) // e.g. 2700.5000
  source                String         @db.VarChar(50)  // "GoldAPI", "MetalsAPI"
  fetchedAt             DateTime       @default(now())
  status                String         @db.VarChar(20)  // "LIVE", "WEEKEND_CLOSED", "FALLBACK_STALE"
  latencyMs             Int?
  isSimulated           Boolean        @default(false)  // عزل صارم: true فقط أثناء الاختبارات والتطوير
  environment           String         @default("PRODUCTION") @db.VarChar(20) // "PRODUCTION", "STAGING", "DEVELOPMENT"

  @@index([symbol, fetchedAt(sort: Desc)])
  @@index([isSimulated, environment])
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
  priceUSD              Decimal        @db.Decimal(12, 4) // السعر بالدولار
  change24h             Decimal?       @db.Decimal(8, 4)
  changePercent24h      Decimal?       @db.Decimal(6, 2)
  high24h               Decimal?       @db.Decimal(12, 4)
  low24h                Decimal?       @db.Decimal(12, 4)
  source                String         @db.VarChar(50)
  isSimulated           Boolean        @default(false)
  updatedAt             DateTime       @default(now())

  country               Country        @relation(fields: [countryCode], references: [code], onDelete: Cascade)

  @@unique([countryCode, carat, isSimulated])
  @@index([countryCode, carat])
  @@map("carat_prices")
}

// ----------------------------------------------------
// 4. سجل الأسعار التاريخية مع إمكانية التدقيق الكامل
// ----------------------------------------------------
model PriceHistoryTick {
  id                    BigInt         @id @default(autoincrement())
  countryCode           String         @db.VarChar(5)
  carat                 Int            // 24, 21, 18
  open                  Decimal        @db.Decimal(12, 4)
  high                  Decimal        @db.Decimal(12, 4)
  low                   Decimal        @db.Decimal(12, 4)
  close                 Decimal        @db.Decimal(12, 4)
  spotUSD               Decimal        @db.Decimal(12, 4) // أصل الأونصة العالمية للتدقيق
  exchangeRateUsed      Decimal        @db.Decimal(12, 6) // سعر الصرف المستخدم في ذلك اليوم
  source                String         @db.VarChar(50)  // مصدر السعر
  marketStatus          String         @default("OPEN") @db.VarChar(20) // "OPEN", "WEEKEND_CLOSED"
  isSimulated           Boolean        @default(false)  // لمنع تلوث السجل التاريخي بالبيانات التجريبية
  recordedAt            DateTime       @db.Date
  timestamp             DateTime       @default(now())

  country               Country        @relation(fields: [countryCode], references: [code], onDelete: Cascade)

  @@unique([countryCode, carat, recordedAt, isSimulated])
  @@index([countryCode, carat, recordedAt(sort: Desc)])
  @@map("price_history_ticks")
}

// ----------------------------------------------------
// 5. سجل أسعار الصرف التاريخي (Exchange Rate History)
// ----------------------------------------------------
model ExchangeRateHistory {
  id                    String         @id @default(uuid())
  countryCode           String         @db.VarChar(5)
  rateToUSD             Decimal        @db.Decimal(12, 6) // 3.750000
  source                String         @db.VarChar(50)  // "SAMA", "OpenExchangeRates"
  recordedAt            DateTime       @default(now())

  country               Country        @relation(fields: [countryCode], references: [code], onDelete: Cascade)

  @@index([countryCode, recordedAt(sort: Desc)])
  @@map("exchange_rate_history")
}

// ----------------------------------------------------
// 6. كتالوج السبائك والمسكوكات الرسمية (Bullion & Coins)
// ----------------------------------------------------
model BullionProduct {
  id                    String         @id @default(uuid())
  countryCode           String         @db.VarChar(5)
  nameAr                String         @db.VarChar(150)
  weightGrams           Decimal        @db.Decimal(10, 4)
  carat                 Int            @default(24)
  purityPercent         Decimal        @default(99.99) @db.Decimal(5, 2)
  baseMakingCharge      Decimal        @db.Decimal(8, 2)
  isExemptVat           Boolean        @default(true) // 0% VAT للسبائك نقاء >= 99%
  popularBrands         String[]
  displayOrder          Int            @default(0)

  country               Country        @relation(fields: [countryCode], references: [code], onDelete: Cascade)

  @@index([countryCode, weightGrams])
  @@map("bullion_products")
}

// ----------------------------------------------------
// 7. مدن وأسواق الصاغة الحقيقية (City Data)
// ----------------------------------------------------
model City {
  id                    String         @id @default(uuid())
  countryCode           String         @db.VarChar(5)
  slug                  String         @db.VarChar(50)
  nameAr                String         @db.VarChar(100)
  nameEn                String         @db.VarChar(100)
  popularSouqs          Json
  averageMakingCharge21 Decimal        @db.Decimal(8, 2)
  guideContentAr        String         @db.Text
  isActive              Boolean        @default(true)

  country               Country        @relation(fields: [countryCode], references: [code], onDelete: Cascade)

  @@unique([countryCode, slug])
  @@map("cities")
}

// ----------------------------------------------------
// 8. سجل صحة مزودي البيانات (API Health & Freshness Log)
// ----------------------------------------------------
model ApiHealthLog {
  id                    String         @id @default(uuid())
  provider              String         @db.VarChar(50) // "GoldAPI", "MetalsAPI"
  endpoint              String         @db.VarChar(255)
  statusCode            Int
  latencyMs             Int
  isSuccess             Boolean
  lastSuccessfulSync    DateTime?
  errorMessage          String?        @db.Text
  checkedAt             DateTime       @default(now())

  @@index([provider, checkedAt(sort: Desc)])
  @@map("api_health_logs")
}

// ----------------------------------------------------
// 9. سجل التحقق والشذوذ السعري (Anomaly Detection Logs)
// ----------------------------------------------------
model AnomalyLog {
  id                    String         @id @default(uuid())
  source                String         @db.VarChar(50)
  attemptedPriceUSD     Decimal        @db.Decimal(12, 4)
  lastKnownPriceUSD     Decimal        @db.Decimal(12, 4)
  deviationPercent      Decimal        @db.Decimal(6, 2)
  timeElapsedSeconds    Int
  reason                String         @db.VarChar(255)
  actionTaken           String         @db.VarChar(100) // "REJECTED_ALERT_SENT"
  createdAt             DateTime       @default(now())

  @@map("anomaly_logs")
}
```
