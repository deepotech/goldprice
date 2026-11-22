# وثيقة معمارية التخزين المؤقت — Cache Architecture Specification

## 1. تصميم طبقة الـ Cache التجريدية (Cache Abstraction)
تم بناء واجهة موحدة `ICacheAdapter` تسمح بتبديل وسيط التخزين بسهولة تامة:

```typescript
export interface ICacheAdapter {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<boolean>;
  clear(): Promise<void>;
  has(key: string): Promise<boolean>;
}
```

---

## 2. المحول المعتمد في Phase 1: In-Memory Cache
- **المحول الحالي:** `InMemoryCacheAdapter` مبني باستخدام `Map<string, CacheEntry>` داخل ذاكرة عملية Node.js.
- **إدارة الصلاحية (TTL):** يتم فحص وقت انتهاء الصلاحية تلقائياً عند كل استعلام وحذف السجلات المنتهية.
- **التكلفة:** **مجاني 100%** ولا يحتاج لأي خوادم إضافية.
- **تنبيه تقني هام:** الذاكرة المحلية داخل الخادم لا يتم مشاركتها بين النسخ الموزعة في البيئات السحابية Serverless (مثل Vercel Multi-Region Functions). هذا السلوك مناسب تماماً لمرحلة التطوير والإنتاج الأولي منخفض التكلفة، لكون السعر يُطلب مرة واحدة كل 60 ثانية.

---

## 3. مسار الترقية إلى خادم Redis الموزع مستقبلاً
عند نمو الزيارات والحاجة لمشاركة الكاش بين خوادم متزامنة، يتم إنشاء فئة جديدة `RedisCacheAdapter` تطبق نفس واجهة `ICacheAdapter` عبر حزمة `ioredis` أو `@upstash/redis` وتمريرها للنظام دون تعديل أي سطر في منطق التطبيق.
