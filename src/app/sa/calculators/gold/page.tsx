import React from 'react';
import type { Metadata } from 'next';
import { GoldCalculator } from '@/components/calculators/GoldCalculator';
import { getMarketDisplayPrices } from '@/lib/services/price-display.service';
import { Alert } from '@/components/ui/Alert';

export const metadata: Metadata = {
  title: 'حاسبة سعر الذهب في السعودية | حساب المصنعية والضريبة',
  description: 'احسب القيمة الدقيقة لقطع الذهب والمشغولات بالريال السعودي بناءً على سعر السوق الفوري، مع تفصيل المصنعية وضريبة القيمة المضافة ZATCA 15% أو نسبة الصفر للسبائك.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/sa/calculators/gold',
  },
};

export default async function GoldCalculatorPage() {
  const marketData = await getMarketDisplayPrices('SA');

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      {/* Page Header */}
      <div className="border-b border-surface-border pb-6">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-bold text-gold-700 bg-gold-100 px-2.5 py-1 rounded-full">
            أداة حسابية معتمدة
          </span>
          <span className="text-xs text-slate-500 font-medium">المملكة العربية السعودية (SAR)</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
          حاسبة سعر الذهب الشاملة والمصنعية
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          أداة دقيقة لحساب قيمة الذهب الخام، تكلفة المصنعية التقديرية، والضريبة الاسترشادية لجميع العيارات (24، 22، 21، 18، 14).
        </p>
      </div>

      {marketData.isSimulated && (
        <Alert type="warning" title="تنبيه وضع المحاكاة">
          الأسعار الأساسية المستخدمة في الحساب حالياً مستندة إلى بيانات محاكاة تجريبية لأغراض بناء الواجهة في بيئة التطوير.
        </Alert>
      )}

      {/* Main Calculator */}
      <GoldCalculator initialSpotPriceUSD={marketData.spotPriceUSD || 2700.5} initialCarat={21} />

      {/* Educational Guide */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
        <div className="bg-white p-5 rounded-xl border border-surface-border space-y-2">
          <h2 className="text-sm font-bold text-navy-900">كيف تحسب سعر الذهب قبل الشراء؟</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            1. اطلب من البائع وزن القطعة بميزان الصاغة الحساس بدقة (مثلاً: 12.35 جم).<br />
            2. تأكد من العيار المدموغ على القطعة (عيار 21 أو 18).<br />
            3. اسأل عن قيمة المصنعية للجرام بشكل منفصل قبل الاتفاق.<br />
            4. أضف ضريبة القيمة المضافة 15% على إجمالي قيمة الذهب والمصنعية للمشغولات.
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-surface-border space-y-2">
          <h2 className="text-sm font-bold text-navy-900">الفرق بين السبائك والمشغولات في الضريبة</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            وفقاً للمادة 36 من اللائحة التنفيذية لضريبة القيمة المضافة لهيئة الزكاة والضريبة والجمارك (ZATCA)، فإن سبائك الذهب المؤهلة التي لا يقل نقاؤها عن 99% (عيار 24) تخضع لنسبة الصفر (0%) بشرط وجود شهادة معتمدة، بينما تخضع المشغولات والحلي للنسبة الأساسية 15%.
          </p>
        </div>
      </div>
    </div>
  );
}
