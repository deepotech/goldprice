import React from 'react';
import type { Metadata } from 'next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { ShieldCheck, Compass, Target } from 'lucide-react';

export const metadata: Metadata = {
  title: 'عن المنصة ورسالتها',
  description: 'تعرف على منصة أسعار الذهب: منصة معلوماتية عربية متخصصة ومستقلة لرصد أسعار الذهب والمعادن الثمينة وحساب الضرائب والزكاة بشفافية تامة.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/about',
  },
};

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      <div className="border-b border-surface-border pb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
          عن منصة أسعار الذهب
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          بوابة متخصصة ومستقلة تهدف إلى تمكين المستهلكين والمستثمرين في المملكة العربية السعودية من الوصول إلى بيانات تسعير الذهب الموثقة بشفافية رياضية كاملة.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <div className="w-10 h-10 rounded-lg bg-gold-100 text-gold-600 flex items-center justify-center mb-2">
              <Target className="w-5 h-5" />
            </div>
            <CardTitle as="h2">رؤيتنا</CardTitle>
          </CardHeader>
          <CardContent className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            أن نكون المرجع الرقمي الأكثر موثوقية ودقة لأسعار الذهب وحسابات الصاغة والزكاة في المملكة والخليج العربي.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="w-10 h-10 rounded-lg bg-navy-800 text-gold-400 flex items-center justify-center mb-2">
              <Compass className="w-5 h-5" />
            </div>
            <CardTitle as="h2">رسالتنا</CardTitle>
          </CardHeader>
          <CardContent className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            تقديم بيانات واضحة تفصل سعر الذهب الخام عن المصنعية والضرائب، لتمكين المستهلك من اتخاذ قرارات مالية واعية.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center mb-2">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <CardTitle as="h2">قيمنا</CardTitle>
          </CardHeader>
          <CardContent className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            النزاهة، الحياد، الدقة الرياضية الصارمة، والالتزام بالقوانين والمعايير التنظيمية لهيئة الزكاة والضريبة والجمارك (ZATCA).
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>الاستقلالية والحياد التام</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            منصة أسعار الذهب ليست متجراً لبيع الذهب ولا جهة صرافة، ولا تتبع لأي تاجر مجوهرات معين. المنصة محايدة تماماً ولا تسوّق لمحل أو جهة دون أخرى.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
