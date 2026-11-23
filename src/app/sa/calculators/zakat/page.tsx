import React from 'react';
import type { Metadata } from 'next';
import { ZakatCalculator } from '@/components/calculators/ZakatCalculator';
import { getMarketDisplayPrices } from '@/lib/services/price-display.service';
import { Alert } from '@/components/ui/Alert';

export const metadata: Metadata = {
  title: 'حاسبة زكاة الذهب الشرعية في السعودية | نصاب 85 جرام عيار 24',
  description: 'احسب زكاة الذهب بالريال السعودي وفق الضوابط الفقهية المعتمدة (نصاب 85 جرام من الذهب الخالص عيار 24 بنسبة 2.5% بعد مرور الحول الهجري). تفصيل أحكام السبائك وحلي النساء.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/sa/calculators/zakat',
  },
};

export default async function ZakatCalculatorPage() {
  const marketData = await getMarketDisplayPrices('SA');
  const price24k = marketData.carats[24]?.pricePerGram || 325.53;

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      <div className="border-b border-surface-border pb-6">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full">
            أداة حسابية فقهية استرشادية
          </span>
          <span className="text-xs text-slate-500 font-medium">وفق المنهج الفقهي المعتمد</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
          حاسبة زكاة الذهب الشرعية
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          أداة دقيقة لحساب بلوغ نصاب الذهب (85 جراماً من الذهب الخالص عيار 24) وتحديد مقدار الزكاة الواجب إخراجها (ربع العُشر 2.5%) بالجرامات والريال السعودي.
        </p>
      </div>

      {marketData.isSimulated && (
        <Alert type="warning" title="تنبيه وضع المحاكاة">
          الأسعار الأساسية المستخدمة في تقدير قيمة الزكاة حالياً مستندة إلى بيانات محاكاة تجريبية لأغراض بناء الواجهة في بيئة التطوير.
        </Alert>
      )}

      {/* Main Zakat Calculator */}
      <ZakatCalculator initialPrice24k={price24k} />

      {/* Jurisprudence Guide */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
        <div className="bg-white p-5 rounded-xl border border-surface-border space-y-2">
          <h2 className="text-sm font-bold text-navy-900">شروط وجوب زكاة الذهب</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            1. <strong>بلوغ النصاب:</strong> أن يبلغ الذهب الخالص المملوك 85 جراماً من عيار 24 (أو ما يعادله من العيارات الأخرى كـ 97.14 جرام عيار 21).<br />
            2. <strong>تمام الحول:</strong> مرور سنة قمرية هجرية كاملة (354 يوماً) على ملكية النصاب.<br />
            3. <strong>الملك التام:</strong> أن يكون المال مملوكاً للمزكي مستقراً بيده حراً من الديون المستغرقة.
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-surface-border space-y-2">
          <h2 className="text-sm font-bold text-navy-900">حكم زكاة حلي المرأة المستعمل</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            الحلي المخصص للزينة والاستعمال المعتاد المباح للمرأة محل خلاف فقهي معتبر:<br />
            • <strong>مذهب الجمهور (المالكية والشافعية والحنابلة):</strong> لا زكاة فيه إذا كان للاستعمال المعتاد غير المسرف.<br />
            • <strong>مذهب الحنفية وقول جماعة من المحققين:</strong> تجب فيه الزكاة إذا بلغ النصاب وحال عليه الحول عملاً بعموم نصوص الزكاة.
          </p>
        </div>
      </div>
    </div>
  );
}
