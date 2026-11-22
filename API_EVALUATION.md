# تقييم مصادر البيانات وهندسة التسعير — API Evaluation & Pricing Engine

## 1. مقارنة وتقييم مزودي بيانات الذهب (Gold API Providers Benchmark)

| المزود (API Provider) | خطط الأسعار (Pricing Tiers) | حدود الطلبات (Rate Limits) | زمن التحديث (Update Latency) | دعم العملات (Currencies) | دعم الأسعار التاريخية | شروط العرض العام (Public Display) | الموثوقية والتقييم النهائي |
|---|---|---|---|---|---|---|---|
| **GoldAPI.io** | • مجاني: 300 طلب/ش<br>• Pro: $99/ش (طلبات REST غير محدودة)<br>• Business: $169/ش | غير محدود في خطة Pro مع سقف معقول للـ Rate Limit | لحظي (Real-time Spot) متزامن مع بورصات المعادن | يدعم SAR, AED, KWD, EGP, USD ومختلف العملات | متوفر (سنة إلى أكثر حسب الخطة) | **مسموح صراحة** للاستخدام في المواقع والتطبيقات العامة | **المزود الأساسي الموصى به (Primary API)**: تخصص كامل بالمعادن الثمينة وسعر شهري ثابت دون مفاجآت الفوترة |
| **Metals-API.com** | • مجاني: 100 طلب/يوم<br>• Starter: $5/ش (500 طلب/يوم)<br>• Pro: $19/ش (5000 طلب/يوم)<br>• Business: $49/ش | يتناسب طردياً مع الخطة (سقف يومي محدد) | من 60 ثانية إلى 10 دقائق حسب الخطة | يدعم أكثر من 170 عملة بما فيها العملات العربية | متوفر في خطط Pro وما فوق | مسموح مع مراعاة سقف الاستهلاك اليومي | **المزود الاحتياطي الموصى به (Secondary Backup)**: تكلفة منخفضة جداً ومناسب كخط دفاع ثانٍ عند انقطاع المزود الرئيسي |
| **Twelve Data** | • مجاني محدود<br>• Grow: $29/ش<br>• Pro: $79/ش | نظام الائتمان (Credits / min) | فوري مباشر (WebSocket + REST) | يدعم أزواج العملات العالمية وXAU/USD | متوفر بعمق تاريخي كبير جداً (OHLCV) | يتطلب ترخيصاً تجارياً مخصصاً لبث الأسعار العامة للجمهور | **خيار ممتاز للبيانات التاريخية والرسوم البيانية المعقدة**، ولكن تسعير الـ Public Display أعلى تكلفة |
| **Swissquote / Fallback Feed** | مجاني / Scraping قانوني لأغراض الطوارئ | محدد بحذر | متأخر قليلاً (15 دقيقة) | USD (XAU/USD) | محدود | غير تجاري مباشر | **خط دفاع ثالث للطوارئ القصوى فقط** |

---

## 2. هندسة استهلاك البيانات والتخزين المؤقت (Data Consumption Architecture)

لتوفير أقصى سرعة للمستخدم وحماية الميزانية من استهلاك ملايين الطلبات الشهرية، صممنا نظام وسيط ذكي (Edge Caching & Stale-While-Revalidate):

```mermaid
flowchart TD
    User([المستخدم النهائي]) --> Cloudflare[Cloudflare Edge CDN]
    Cloudflare -- Cache Hit (60s) --> ReturnCached[عرض السعر المخزن فوراً < 50ms]
    Cloudflare -- Cache Miss / Expired --> NextServer[Next.js Server / API Route]
    
    NextServer --> RedisCache[(Redis Cache / Memory Layer)]
    RedisCache -- ساري الصلاحية --> ReturnRedis[إرجاع السعر المخزن محلياً]
    
    RedisCache -- منتهي الصلاحية --> CronWorker[Background Data Sync Worker]
    CronWorker --> PrimaryAPI[GoldAPI.io - Primary]
    
    PrimaryAPI -- نجاح الاستجابة --> ValidationLayer[طبقة التحقق واكتشاف الشذوذ]
    PrimaryAPI -- فشل / Timeout --> BackupAPI[Metals-API - Backup]
    
    BackupAPI -- نجاح الاستجابة --> ValidationLayer
    BackupAPI -- فشل المصدرين --> EmergencyState[تفعيل وضع الطوارئ: عرض آخر سعر موثوق مع وسم Stale]
    
    ValidationLayer -- فحص منطقي سليم --> UpdateRedis[(تحديث قاعدة البيانات والـ Redis)]
    ValidationLayer -- اكتشاف شذوذ سعري > 5% --> AlertAdmin[رفض السعر فوراً + إشعار تنبيه]
```

---

## 3. طبقة التحقق واكتشاف الشذوذ السعري (Anomaly Detection Rules)
قبل حفظ أو عرض أي سعر مستلم من أي API، يمر بالضوابط التالية:
1. **فحص النطاق السعري (Range Sanity Check):**
   - هل سعر أونصة الذهب يقع ضمن حدود منطقية؟ (مثال: ألا يقل عن 1,500$ ولا يزيد عن 5,000$ في الظروف الحالية).
2. **فحص معدل التغير المفاجئ (Volatility Spike Check):**
   - إذا تغير السعر بأكثر من **±4%** في غضون 60 ثانية مقارنة بآخر سعر مسجل، يتم تعليق التحديث وطلب تأكيد فوري من المزود الاحتياطي لتفادي أخطاء الـ Fat-Finger أو الخلل في خوادم المزود.
3. **فحص العملة والوحدة (Unit & Currency Sanity):**
   - التحقق من أن القيمة المستلمة تعبر عن الأونصة الترويسية (Troy Ounce = 31.1034768g) وليس الأونصة العادية (Avoirdupois Ounce = 28.3495g).

---

## 4. معادلات احتساب الأسعار المعتمدة (Mathematical Pricing Formulas)

### أ. سعر جرام الذهب الخالص عيار 24 (بالعملة المحلية):
$$\text{Price}_{24K} = \frac{\text{Spot Ounce Price (USD)} \times \text{USD to Local Currency Exchange Rate}}{31.1034768}$$

- *في السعودية:* سعر الصرف ثابت = `3.75 SAR`.
- *مثال توضيحي:* إذا كان سعر الأونصة العالمي = `$2,700.00`:
$$\text{Price}_{24K} = \frac{2700 \times 3.75}{31.1034768} = \frac{10125}{31.1034768} \approx 325.53 \text{ SAR/gram}$$

### ب. سعر جرام الذهب لأي عيار (Carat Formula):
$$\text{Price}_{\text{Carat}} = \text{Price}_{24K} \times \left(\frac{\text{Carat}}{24}\right)$$

- **عيار 22:** $\text{Price}_{24K} \times (22 / 24) = \text{Price}_{24K} \times 0.91667$
- **عيار 21:** $\text{Price}_{24K} \times (21 / 24) = \text{Price}_{24K} \times 0.87500$
- **عيار 18:** $\text{Price}_{24K} \times (18 / 24) = \text{Price}_{24K} \times 0.75000$
- **عيار 14:** $\text{Price}_{24K} \times (14 / 24) = \text{Price}_{24K} \times 0.58333$

### ج. سعر بيع السبائك (Bullion Pricing):
$$\text{Bullion Price} = (\text{Weight in grams} \times \text{Price}_{24K}) + \text{Fabrication Premium (المصنعية التقديرية)}$$
- السبائك بوزن 100 جرام فأكثر تقترب مصنعيتها من 1-2 ريال للجرام.
- السبائك الصغيرة (1 جرام إلى 5 جرام) ترتفع مصنعيتها نسبياً لتغطية تكاليف التغليف والتصنيع.
- **تطبيق الضريبة:** 0% ضريبة قيمة مضافة في السعودية للسبائك نقاء $\ge 99\%$.

### د. سعر الذهب المستعمل / الكسر (Scrap Buyback Price):
$$\text{Scrap Buy Price} = \text{Carat Raw Price} - \text{Merchant Spread Margin (هامش المحل)}$$
- يتراوح هامش خصم المحل عادة بين 1.5% إلى 3% من السعر الخام لتغطية تكاليف إعادة الصهر وفارق السوق.

---

## 5. حالة ونزاهة البيانات (Data Integrity & Status Display)
يحصل كل سعر على كائن حالة بيانات إلزامي (Data State Object) يعرض للمستخدم في الواجهة:
```json
{
  "price": 373.25,
  "currency": "SAR",
  "carat": 21,
  "unit": "gram",
  "source": "GoldAPI (London Bullion Market Feed)",
  "timestamp": "2026-11-22T17:10:00Z",
  "status": "LIVE", // ["LIVE", "MARKET_CLOSED", "STALE_FALLBACK", "CALCULATED"]
  "market_state": "OPEN" // ["OPEN", "WEEKEND_CLOSED"]
}
```
المستخدم يعرف دائماً وبكل أمانة متى حُدث السعر ومصدره وحالته دون أي تضليل.
