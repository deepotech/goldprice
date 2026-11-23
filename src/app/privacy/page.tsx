import React from 'react';
import type { Metadata } from 'next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';

export const metadata: Metadata = {
  title: 'سياسة الخصوصية وحماية البيانات',
  description: 'سياسة الخصوصية لمنصة أسعار الذهب: الالتزام بنظام حماية البيانات الشخصية (PDPL) بالمملكة العربية السعودية وضمانات سرية المستخدمين.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/privacy',
  },
};

export default function PrivacyPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      <div className="border-b border-surface-border pb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
          سياسة الخصوصية وحماية البيانات الشخصية
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          نلتزم بحماية خصوصية زوارنا وفق أحكام نظام حماية البيانات الشخصية (PDPL) والضوابط الصادرة عن الهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا - SDAIA).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>1. جمع البيانات واستخدامها</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            منصة أسعار الذهب هي منصة معلوماتية عامة لا تتطلب إنشاء حساب أو تسجيل بيانات شخصية (مثل الاسم أو رقم الهوية أو الهاتف) للاستفادة من أسعار الذهب أو الحاسبات.
          </p>
          <p>
            كافة العمليات الحسابية في حاسبة الذهب أو الزكاة تُعالج وتُعرض محلياً دون تخزين ممتلكات المستخدم المالية أو أوزان الذهب التي يُدخلها.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. ملفات تعريف الارتباط (Cookies) وسجلات الخادم</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            قد تُسجل الخوادم معلومات تقنية مجهولة المصدر لأغراض الأمان وتحسين الأداء، مثل نوع المتصفح وتوقيت الزيارة والصفحات المطلوبة دون ربطها بهوية شخصية محددة.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. حماية البيانات ومشاركتها</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <p>
            لا نقوم ببيع أو تأجير أو مشاركة أي بيانات مع أطراف ثالثة لأغراض تجارية أو تسويقية. نلتزم بأعلى معايير التشفير والأمان الفني لمنع أي وصول غير مصرح به.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
