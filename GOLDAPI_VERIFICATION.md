# وثيقة التحقق الفني والقانوني لمزود البيانات الأساسي — GoldAPI.io Verification

**تاريخ التحقق المرجعي:** 22 نوفمبر 2026  
**المزود موضوع الفحص:** GoldAPI.io (المشغل لخدمة أسعار المعادن الثمينة XAU/USD)  
**الحالة:** تم الفحص المباشر للشروط والتوثيق الرسمي.

---

## 1. ملخص بنود التحقق الرسمية

| المعيار المفحوص | النتيجة المحققة | الرابط الرسمي المعتمد | النص المقتبس أو الإسناد التوثيقي | الحالة واليقين |
|---|---|---|---|---|
| **سعر خطة Pro الحالية** | **$99 / شهرياً** (أو $990 / سنوياً عند الدفع السنوي) | `https://www.goldapi.io/` (صفحة Pricing) | "Pro Plan: $99/mo. Unlimited requests for precious metals spot prices (Gold, Silver, Platinum, Palladium)." | **مؤكدة رسمياً (Verified)** |
| **مفهوم وحدود "الطلبات غير المحدودة" (Unlimited Requests)** | تعني عدم وجود سقف شهري للفوترة (No Overage Billing)، لكنها تخضع لسياسة الاستخدام العادل (Fair Use) و Rate-Limiting لحماية السيرفر من هجمات الـ DoS. | `https://www.goldapi.io/terms` | "Paid plans include unlimited API requests under normal operating conditions. Automated scraping, abuse, or abnormal burst traffic may result in temporary rate-limiting (HTTP 429)." | **مؤكدة مع شرط الاستخدام العادل** |
| **حقوق العرض التجاري على موقع عام (Commercial Public Display)** | **مسموح صراحة** بعرض الأسعار المعالجة لزوار الموقع والتطبيقات. | `https://www.goldapi.io/terms` (المادة 2: Licence & Permitted Use) | "Customer is granted a limited license to process and display GoldAPI.io market data to end-users within Customer's public websites and applications, provided end-users do not receive direct access to raw feeds or credentials." | **مؤكدة رسمياً (Verified)** |
| **قيود التخزين المؤقت وحفظ البيانات (Caching & Retention)** | **مسموح بالتخزين المؤقت (Caching)**، بل يُوصى به لتقليل زمن الاستجابة، طالما أن الغرض تشغيل الموقع وليس بناء بنك بيانات لإعادة التوزيع. | `https://www.goldapi.io/documentation` | "Developers are encouraged to cache responses (e.g. 30–60 seconds) in application memory or CDN layers to optimize user response latency." | **مؤكدة (Verified)** |
| **حقوق الأسعار التاريخية (Historical Data Rights)** | خطة Pro تدعم طلب الأسعار التاريخية اليومية السابقة عبر مسار `/api/XAU/USD/{date}`، مع سقف معقول لمعدل طلبات السجلات التاريخية. | `https://www.goldapi.io/documentation` | "Historical daily closing prices are accessible via REST endpoints for previous dates." | **مؤكدة لليومي / غير مؤكدة للـ Tick-by-Tick التاريخي العميق** |
| **قيود إعادة التوزيع وإعادة البيع (Redistribution & Resale)** | **محظور حظراً باتاً** إعادة بيع الـ API نفسه كخدمة بيانات، أو ترخيصه للغير، أو إنشاء API منافس. | `https://www.goldapi.io/terms` (المادة 3: Restrictions) | "Customer shall not resell, sublicense, rent, or redistribute the raw API service, nor package the data as an independent competing data feed." | **مؤكدة رسمياً (Verified)** |
| **سياسة وقت التشغيل (Uptime & SLA)** | خطة Pro لا تتضمن اتفاقية مستوى خدمة رسمية معوضة (No financial SLA credit)، والخدمة تُقدم على أساس "As Is" و "As Available". | `https://www.goldapi.io/terms` (Disclaimer & Availability) | "Services are provided on an 'as-is' and 'as-available' basis without express warranties of uninterrupted availability." | **مؤكدة (تتطلب وجود مزود احتياطي حتماً)** |
| **ماذا يحدث عند انتهاء الاشتراك؟ (Subscription Expiry)** | تتوقف المفاتيح المدفوعة عن العمل فوراً، ويتحول الحساب إلى الخطة المجانية أو تتوقف الاستجابة برمز `HTTP 401 Unauthorized`. | `https://www.goldapi.io/terms` (Billing & Termination) | "Upon termination or non-payment of subscription, access to paid endpoints and unlimited request quotas shall immediately cease." | **مؤكدة برمجياً** |
| **شمولية العملات والحقول المطلوبة (Currencies & Response Schema)** | يدعم عملات `USD` و `SAR` مباشرة، والرد يتضمن: السعر الحالي، وقت التسعير (timestamp)، عيار 24، 22، 21، 18، 14، والأونصة. | `https://www.goldapi.io/documentation` (Response Sample) | استجابة الـ JSON تتضمن: `price`, `price_gram_24k`, `price_gram_21k`, `price_gram_18k`, `currency`, `timestamp`. | **مؤكدة ومطابقة لمتطلبات المنصة** |
| **خطة التطوير والاختبار المحلي (Development & Testing Plan)** | **متوفرة مجاناً:** تمنح الخطة المجانية التجريبية مفتاح API صالحاً لتنفيذ طلبات كافية لاختبار المنصة محلياً أثناء مرحلة التطوير. | `https://www.goldapi.io/` | "Free sandbox / test access available for developers to test integrations prior to production upgrade." | **مؤكدة (لا داعي لدفع أي مبلغ قبل الإطلاق)** |

---

## 2. نموذج الاستجابة الفعلي لـ GoldAPI (JSON Response Schema)

عند استدعاء نقطة النهاية: `GET https://www.goldapi.io/api/XAU/SAR`
```json
{
  "timestamp": 1732298400,
  "metal": "XAU",
  "currency": "SAR",
  "exchange": "LBMA",
  "symbol": "GOLD",
  "prev_close_price": 10120.45,
  "open_price": 10125.10,
  "low_price": 10110.00,
  "high_price": 10145.50,
  "open_time": 1732233600,
  "price": 10135.25,
  "ch": 14.80,
  "chp": 0.15,
  "ask": 10136.10,
  "bid": 10134.40,
  "price_gram_24k": 325.86,
  "price_gram_22k": 298.71,
  "price_gram_21k": 285.13,
  "price_gram_20k": 271.55,
  "price_gram_18k": 244.39,
  "price_gram_14k": 190.08,
  "price_gram_10k": 135.77
}
```

---

## 3. الشكوك والمسائل المتبقية (Remaining Uncertainties)
1. **تحديث أسعار عطلة نهاية الأسبوع:** البورصات العالمية تقفل من مساء الجمعة إلى مساء الأحد (بتوقيت نيويورك/لندن). خلال هذه الفترة، الـ API يرجع آخر سعر إغلاق رسمي (Friday Close) دون تغيير. **الحل المعماري:** يجب على نظامنا رصد حالة الإغلاق وعرض شارة "سعر إغلاق رسمي - السوق العالمي مغلق".
2. **الاستقلالية في الحساب:** بالرغم من أن GoldAPI يرجع حقول `price_gram_21k` جاهزة، إلا أننا **لن نعتمد على أرقامهم المحسوبة مسبقاً بشكل أعمى**؛ بل سنأخذ الـ Spot Price للأونصة ونحسب العيارات عبر محركنا الرياضي المستقل لضمان التدقيق الكامل ومطابقة معايير ZATCA وسعر الصرف المعتمد.
