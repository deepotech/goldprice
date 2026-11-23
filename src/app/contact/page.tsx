import React from 'react';
import type { Metadata } from 'next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Mail, MessageSquare, Clock } from 'lucide-react';

export const metadata: Metadata = {
  title: 'اتصل بنا والاستفسارات',
  description: 'تواصل مع فريق منصة أسعار الذهب للاستفسارات الفنية والملاحظات حول دقة البيانات والحاسبات.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/contact',
  },
};

export default function ContactPage() {
  return (
    <div className="max-w-3xl mx-auto space-y-8 py-4">
      <div className="border-b border-surface-border pb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
          اتصل بنا والاستفسارات
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          نرحب بآرائكم وملاحظاتكم الفنية حول المنصة ومنهجية الحسابات وجودة البيانات.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="w-10 h-10 rounded-lg bg-gold-100 text-gold-700 flex items-center justify-center mb-2">
              <Mail className="w-5 h-5" />
            </div>
            <CardTitle as="h2">البريد الإلكتروني المباشر</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-slate-600 space-y-2">
            <p>للاستفسارات والملاحظات التقنية:</p>
            <p className="font-mono font-bold text-navy-900 dir-ltr text-left">
              support@goldpriceplatform.com
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="w-10 h-10 rounded-lg bg-navy-800 text-gold-400 flex items-center justify-center mb-2">
              <Clock className="w-5 h-5" />
            </div>
            <CardTitle as="h2">أوقات العمل والتواصل</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-slate-600 space-y-1">
            <p>الأحد – الخميس: 9:00 ص – 5:00 م (بتوقيت الرياض)</p>
            <p className="text-xs text-slate-500">نحرص على مراجعة كافة الرسائل خلال 48 ساعة عمل.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>ملاحظة حول الاستفسارات التجارية والشرعية</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-700 leading-relaxed space-y-2">
          <p>
            نظراً لكون المنصة معلوماتية ومستقلة، فإننا لا نقدم عروض شراء أو بيع للقطع الذهبية الخاصة، كما نعتذر عن تقديم فتاوى فقهية فردية بخصوص الزكاة ونحيل السائلين إلى الجهات الإفتائية الرسمية بالمملكة.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
