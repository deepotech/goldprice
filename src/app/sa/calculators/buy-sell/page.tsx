import React from 'react';
import type { Metadata } from 'next';
import { BuySellCalculator } from '@/components/calculators/BuySellCalculator';
import { getMarketDisplayPrices } from '@/lib/services/price-display.service';
import { Alert } from '@/components/ui/Alert';

export const metadata: Metadata = {
  title: 'حاسبة بيع وشراء الذهب في السعودية | تقدير سعر الكسر والفارق',
  description: 'احسب الفرق بين سعر شراء الذهب الجديد وسعر بيع الذهب المستعمل (الكسر) لمحلات الصاغة بالريال السعودي، وفهم خصم المصنعية والضريبة عند إعادة البيع.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/sa/calculators/buy-sell',
  },
};

export default async function BuySellCalculatorPage() {
  const marketData = await getMarketDisplayPrices('SA');

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      <div className="border-b border-surface-border pb-6">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-bold text-navy-800 bg-slate-100 px-2.5 py-1 rounded-full">
            أداة توعوية واسترشادية
          </span>
          <span className="text-xs text-slate-500 font-medium">سوق الصاغة السعودي</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
          حاسبة بيع وشراء الذهب (تقدير الفارق)
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          تعرف على القيمة التقريبية التي ستحصل عليها عند بيع ذهبك القديم أو المستعمل لمحلات الذهب، وفارق التكلفة الناتج عن المصنعية والضريبة المدفوعة عند الشراء.
        </p>
      </div>

      {marketData.isSimulated && (
        <Alert type="warning" title="تنبيه وضع المحاكاة">
          الأسعار الأساسية المستخدمة في الحساب حالياً مستندة إلى بيانات محاكاة تجريبية لأغراض بناء الواجهة في بيئة التطوير.
        </Alert>
      )}

      {/* Main Buy/Sell Calculator */}
      <BuySellCalculator initialSpotPriceUSD={marketData.spotPriceUSD || 2700.5} initialCarat={21} />

      {/* Critical Guidance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
        <div className="bg-white p-5 rounded-xl border border-surface-border space-y-2">
          <h2 className="text-sm font-bold text-navy-900">لماذا ينخفض سعر بيع الذهب المستعمل عن شرائه؟</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            عندما تشتري قطعة ذهب جديدة، فإنك تدفع: (سعر وزن الذهب الخام + أجور تصنيع القطعة + ضريبة القيمة المضافة 15%). وعند إعادة بيعها لمحلات الصاغة، يشتريها التاجر كـ <strong>ذهب كسر (Scrap)</strong> يُعاد صهره، فلا يدفع قيمة المصنعية أو الضريبة، بل يدفع قيمة وزن الذهب الصافي فقط.
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-surface-border space-y-2">
          <h2 className="text-sm font-bold text-navy-900">نصائح للحصول على أفضل سعر عند البيع</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            • قارن الأسعار بين أكثر من محل صاغة قبل البيع.<br />
            • اعرف وزن القطعة الدقيق وعيارها وسعر جرام الخام لليوم مسبقاً.<br />
            • تأكد من وزن القطعة دون فصوص غير ذهبية إذا كانت الفصوص سهلة النزع.<br />
            • احتفظ بفواتير الشراء الأصلية لإثبات ملكية القطعة وعيارها.
          </p>
        </div>
      </div>
    </div>
  );
}
