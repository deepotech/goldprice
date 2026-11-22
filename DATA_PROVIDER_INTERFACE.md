# وثيقة واجهة مزودي الأسعار — Data Provider Architecture

## 1. فلسفة عزل المزودين (Provider Isolation Philosophy)
لضمان عدم اعتماد المنصة على مزود خارجي وحيد (Vendor Lock-in)، تم تصميم واجهة مشتركة موحدة `IGoldPriceProvider` يلتزم بها أي مزود بيانات حالي أو مستقبلي.

```typescript
export interface IGoldPriceProvider {
  readonly providerName: string;
  readonly isConfigured: boolean;
  fetchSpotPriceUSD(): Promise<ProviderFetchResult>;
}
```

---

## 2. إدارة المفاتيح والأمان (Security & Server-Side Execution)
- **Zero Client Exposure:** لا يتم استدعاء أي API خارجي من المتصفح مباشرة. كافة الاستدعاءات تتم عبر مسارات خادم Next.js (`Server Actions` أو `Route Handlers`).
- المفاتيح السرية (`GOLDAPI_KEY`, `METALS_API_KEY`) تقرأ حصراً من متغيرات البيئة الخفية في بيئة الخادم.
- في Phase 1، صممت الفئات `GoldAPIProvider` و `MetalsAPIProvider` كهياكل تعتمد على فحص التكوين دون تشغيل أي استدعاء شبكي مدفوع حتى موعد Phase 2.
