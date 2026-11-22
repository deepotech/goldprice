# وثيقة إعدادات الدول متعددة الأسواق — Countries Configuration Architecture

## 1. نموذج تكوين الدول (Country Configuration Model)
تم تصميم ملف `src/config/countries.config.ts` ليعمل كـ Single Source of Truth لكافة المعطيات الجغرافية والمالية والتنظيمية لكل دولة دون تكرار الكود.

```typescript
export interface CountryConfig {
  code: SupportedCountryCode;      // 'SA' | 'AE' | 'KW' | 'EG'
  slug: string;                    // مسار الرابط: 'sa', 'ae', إلخ
  nameAr: string;                  // الاسم بالعربية
  nameEn: string;                  // الاسم بالإنجليزية
  locale: string;                  // 'ar-SA'
  direction: 'rtl' | 'ltr';        // اتجاه الصفحة
  currency: {
    code: string;                  // 'SAR'
    symbolAr: string;              // 'ر.س'
    symbolEn: string;              // 'SAR'
    fractionDigits: number;        // 2
  };
  exchangeRate: {
    isPeggedToUSD: boolean;        // مربوط أم معوم
    officialPegRateToUSD?: number; // 3.750000
    sourceName: string;            // المصدر المعتمد
  };
  supportedCarats: readonly SupportedCarat[]; // [24, 22, 21, 18, 14]
  vat: VatConfiguration;          // القواعد الضريبية
  display: CountryDisplaySettings; // العيار المفضل وعلم الدولة
  isActive: boolean;               // مفعل أم مؤجل
}
```

---

## 2. مصفوفة الدول الحالية والمستقبلية (Countries State)

| الدولة | الكود | العملة | سعر الصرف الرسمي | العيارات المدعومة | حالة الضريبة (VAT) | حالة التفعيل في MVP |
|---|---|---|---|---|---|---|
| **المملكة العربية السعودية** | `SA` | `SAR` (ر.س) | 3.750000 (مربوط) | 24, 22, 21, 18, 14 | 15% مشغولات / 0% سبائك $\ge 99\%$ | **مفعلة (Active Launch)** |
| **الإمارات العربية المتحدة** | `AE` | `AED` (د.إ) | 3.672500 (مربوط) | 24, 22, 21, 18 | 5% مشغولات / 0% سبائك مؤهلة | مؤجلة (Inactive) |
| **دولة الكويت** | `KW` | `KWD` (د.ك) | سلة عملات | 24, 22, 21, 18 | 0% (معفاة بالكامل) | مؤجلة (Inactive) |
| **جمهورية مصر العربية** | `EG` | `EGP` (ج.م) | معوم (سعر متغير) | 24, 21, 18, 14 | 14% ضريبة + رسوم دمغة | مؤجلة (Inactive) |

---

## 3. كيفية إضافة دولة جديدة مستقبلاً (Extensibility Guide)
لإضافة دولة جديدة (مثل البحرين `BH` أو عمان `OM`):
1. إضافة كود الدولة في نوع `SupportedCountryCode`.
2. إضافة سجل الإعدادات في كائن `COUNTRIES`.
3. تفعيل المسار الخاص بها بضبط `isActive: true`.
4. **النتيجة:** تعمل الحاسبات، العملات، الضرائب، والصفحات تلقائياً دون تعديل سطر واحد في كود الواجهات.
