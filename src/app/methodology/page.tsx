import React from 'react';
import type { Metadata } from 'next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';

export const metadata: Metadata = {
  title: 'منهجية التسعير ومصادر البيانات',
  description: 'شرح تفصيلي للمعادلات الرياضية، وزن الأونصة الترويسية، معايير نقاء العيارات، وسياسات الدقة والتقريب المالي المتبعة في منصة أسعار الذهب.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/methodology',
  },
};

export default function MethodologyPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      <div className="border-b border-surface-border pb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
          منهجية التسعير ومصادر البيانات
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          نلتزم بأعلى معايير الشفافية المالية والرياضية. يشرح هذا التوثيق كيف يتم احتساب أسعار جرام الذهب لجميع العيارات انطلاقاً من الأونصة العالمية وسعر صرف الريال السعودي.
        </p>
      </div>

      {/* Core Conversion Constant */}
      <Card>
        <CardHeader>
          <CardTitle>1. الثابت المعتمد للأونصة الترويسية (Troy Ounce)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            تُقاس المعادن الثمينة في البورصات العالمية حصراً بـ <strong>الأونصة الترويسية (Troy Ounce - oz t)</strong>، وهي تختلف عن أونصة الأوزان العادية (Avoirdupois Ounce = 28.3495g).
          </p>
          <div className="bg-slate-100 p-4 rounded-lg font-mono text-center font-bold text-navy-900 text-base">
            1 Troy Ounce = 31.1034768 Grams
          </div>
          <p className="text-xs text-slate-500">
            تعتمد المنصة الرقم القياسي الدولي الدقيق $31.1034768$ جراماً دون تقريب مسبق في العمليات الوسيطة لمنع تراكم الأخطاء الحسابية.
          </p>
        </CardContent>
      </Card>

      {/* Equations */}
      <Card>
        <CardHeader>
          <CardTitle>2. معادلات احتساب الجرام للذهب الخالص (عيار 24)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <p>
            يتم احتساب سعر الجرام الصافي الخام لعيار 24 بالريال السعودي وفق المعادلة المباشرة:
          </p>
          <div className="bg-slate-100 p-4 rounded-lg font-mono text-center text-navy-900 text-sm leading-loose">
            سعر جرام 24 (SAR) = [سعر الأونصة بالدولار الأمريكي (USD) × سعر صرف الدولار للريال (3.75)] ÷ 31.1034768
          </div>
          <p>
            حيث يتم تطبيق سعر الصرف الرسمي المعتمد من البنك المركزي السعودي (ساما): 1 دولار أمريكي = 3.750000 ريال سعودي.
          </p>
        </CardContent>
      </Card>

      {/* Carat Factors */}
      <Card>
        <CardHeader>
          <CardTitle>3. معاملات نقاء العيارات (Purity Factors)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <p>
            يتم احتساب باقي العيارات كنسبة كسرية ثابتة من سعر الذهب الخالص عيار 24:
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-surface-border bg-slate-50 text-navy-900 font-bold">
                  <th className="py-2.5 px-3">العيار</th>
                  <th className="py-2.5 px-3">معامل النقاء (الكسر)</th>
                  <th className="py-2.5 px-3">النسبة المئوية للنقاء</th>
                  <th className="py-2.5 px-3">الاستخدام الشائع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                <tr>
                  <td className="py-2.5 px-3 font-bold text-navy-900">عيار 24</td>
                  <td className="py-2.5 px-3 font-mono">24 / 24 = 1.0000</td>
                  <td className="py-2.5 px-3 font-mono">99.9% - 100%</td>
                  <td className="py-2.5 px-3">السبائك والجنيهات الاستثمارية الخالصة</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-bold text-navy-900">عيار 22</td>
                  <td className="py-2.5 px-3 font-mono">22 / 24 ≈ 0.9167</td>
                  <td className="py-2.5 px-3 font-mono">91.67%</td>
                  <td className="py-2.5 px-3">العملات الذهبية والحلي التراثية الخليجية والهندية</td>
                </tr>
                <tr className="bg-gold-50/50 font-semibold text-navy-900">
                  <td className="py-2.5 px-3 font-bold text-gold-700">عيار 21 (الأكثر تداولاً)</td>
                  <td className="py-2.5 px-3 font-mono">21 / 24 = 0.8750</td>
                  <td className="py-2.5 px-3 font-mono">87.50%</td>
                  <td className="py-2.5 px-3">المشغولات والحلي الأكثر شعبية في السوق السعودي</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-bold text-navy-900">عيار 18</td>
                  <td className="py-2.5 px-3 font-mono">18 / 24 = 0.7500</td>
                  <td className="py-2.5 px-3 font-mono">75.00%</td>
                  <td className="py-2.5 px-3">المجوهرات العصرية المرصعة بالأحجار الكريمة</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-bold text-navy-900">عيار 14</td>
                  <td className="py-2.5 px-3 font-mono">14 / 24 ≈ 0.5833</td>
                  <td className="py-2.5 px-3 font-mono">58.33%</td>
                  <td className="py-2.5 px-3">الحلي الاقتصادية والخفيفة</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Rounding Policy */}
      <Card>
        <CardHeader>
          <CardTitle>4. سياسة التقريب المالي غير المتحيز (Half-Up Rounding)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            تتجنب المنصة أخطاء التقريب المدمجة في لغة جافاسكربت الناتجة عن تمثيل الفاصلة العائمة (IEEE 754).
            تُجرى كافة الحسابات الداخلية بدقة تصل إلى <strong>8 خانات عشرية</strong>، ثم تُقرب للعرض النهائي إلى <strong>خانتين عشريتين (هللة واحدة)</strong> باستخدام خوارزمية Half-Up الرياضية القياسية.
          </p>
        </CardContent>
      </Card>

      <Alert type="info" title="تنويه حول أسعار الصاغة والمصنعية">
        الأسعار المعروضة على المنصة تمثل <strong>القيمة العادلة لوزن الذهب الخام</strong>. عند الشراء الفعلي من متاجر التجزئة ومحلات الذهب، يُضاف إلى هذا السعر هامش المصنعية (Making Charge) وأرباح التاجر، بالإضافة إلى ضريبة القيمة المضافة (15%) على المشغولات.
      </Alert>
    </div>
  );
}
