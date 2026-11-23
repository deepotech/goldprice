import React from 'react';
import type { Metadata } from 'next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';

export const metadata: Metadata = {
  title: 'إخلاء المسؤولية القانونية والمالية والشرعية',
  description: 'بيان إخلاء المسؤولية لمنصة أسعار الذهب: حدود الاستخدام، الاسترشاد المالي، الفتاوى الشرعية، واللوائح الضريبية.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/disclaimer',
  },
};

export default function DisclaimerPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      <div className="border-b border-surface-border pb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
          إخلاء المسؤولية القانونية والمالية والشرعية
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          تحدد هذه الصفحة الشروط والحدود القانونية للاعتماد على المعلومات والأدوات الحسابية المتاحة على منصة أسعار الذهب.
        </p>
      </div>

      <Alert type="warning" title="تنبيه عام ملزم">
        المحتوى والبيانات والأدوات المنشورة على هذا الموقع مخصصة لأغراض التثقيف والاسترشاد العام فقط، ولا تشكل بأي حال من الأحوال عروضاً استثمارية ملزمة أو نصائح تداول مالية أو فتاوى شرعية نهائية.
      </Alert>

      {/* Financial Disclaimer */}
      <Card>
        <CardHeader>
          <CardTitle>1. إخلاء المسؤولية المالية والاستثمارية</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            تتغير أسعار الذهب والمعادن الثمينة بشكل مستمر وفق حركة العرض والطلب وتقلبات الأسواق العالمية. البيانات المنشورة على المنصة مبنية على أسعار البورصة الفورية الخام وتستند إلى آخر قراءة متوفرة.
          </p>
          <p>
            المنصة وفريق عملها غير مسؤولين عن أي قرارات بيع أو شراء أو استثمار أو خسائر مالية قد تترتب على استخدام هذه المعلومات. يتحمل المستخدم وحده المسؤولية الكاملة عن أي صفقات تجارية يُجريها في الأسواق.
          </p>
        </CardContent>
      </Card>

      {/* Retail Shop Quote Disclaimer */}
      <Card>
        <CardHeader>
          <CardTitle>2. عروض أسعار محلات الصاغة والتجزئة</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            الحاسبات المتوفرة على الموقع (حاسبة الذهب، وحاسبة البيع والشراء) تقدم <strong>تقديرات تقريبية</strong> تعتمد على سعر الخام والمدخلات الاختيارية للمصنعية.
          </p>
          <p>
            تختلف أسعار محلات الذهب الفعلية عند الشراء والبيع باختلاف:
          </p>
          <ul className="list-disc list-inside space-y-1 text-xs text-slate-600 mr-2">
            <li>تكلفة مصنعية كل قطعة ونوع العلامة التجارية (تصنيع محلي، إيطالي، يدوي، إلخ).</li>
            <li>سياسة المحل في هامش الربح وفارق السعر بين الشراء والبيع (Spread).</li>
            <li>وجود فصوص أو أحجار غير ذهبية في المشغولات المستعملة.</li>
          </ul>
        </CardContent>
      </Card>

      {/* Tax Disclaimer */}
      <Card>
        <CardHeader>
          <CardTitle>3. الاستشارات الضريبية وأنظمة ZATCA</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            تستند التقديرات الضريبية إلى القراءة النظامية للمادة (36) من اللائحة التنفيذية لضريبة القيمة المضافة الصادرة عن هيئة الزكاة والضريبة والجمارك (ZATCA) في المملكة العربية السعودية.
          </p>
          <p>
            لا يُعتبر هذا التحليل استشارة ضريبية أو قانونية معتمدة؛ ويتعين على المؤسسات والشركات والأفراد مراجعة مستشار ضريبي مرخص أو التواصل مباشرة مع الهيئة لتوثيق الوضع الضريبي لتعاملاتهم.
          </p>
        </CardContent>
      </Card>

      {/* Religious / Zakat Disclaimer */}
      <Card>
        <CardHeader>
          <CardTitle>4. حاسبة زكاة الذهب والمسائل الشرعية</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            حاسبة الزكاة أداة رياضية بحتة تُطبق القواعد الحسابية الشائعة (نصاب 85 جراماً من الذهب عيار 24 بنسبة ربع العشر 2.5% بعد مضي الحول).
          </p>
          <p>
            نظراً لوجود تفصيلات فقهية معتبرة بين المذاهب الإسلامية (خاصة في حكم زكاة حلي المرأة المعد للاستعمال المعتاد، والديون، واختلاط الأموال)، فإن المنصة تؤكد على وجوب استفتاء الجهات الشرعية المعتمدة (مثل الرئاسة العامة للبحوث العلمية والإفتاء بالمملكة العربية السعودية) في كل حالة بعينها.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
