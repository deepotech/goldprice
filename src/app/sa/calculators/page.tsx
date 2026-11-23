/**
 * Calculators Hub Page (Phase 4)
 * Index page for all gold calculators in the Saudi market.
 */

import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = {
  title: 'حاسبات الذهب | حاسبة المصنعية والبيع والشراء والزكاة',
  description:
    'دليل حاسبات الذهب المتخصصة في السعودية: حاسبة سعر الذهب مع المصنعية والضريبة، حاسبة البيع والشراء الاسترشادية، وحاسبة زكاة الذهب الفقهية.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/sa/calculators',
  },
};

const calculators = [
  {
    title: 'حاسبة سعر الذهب والمصنعية',
    description:
      'احسب السعر الإجمالي للذهب بالجرام والعيار مع إضافة قيمة المصنعية وتطبيق ضريبة القيمة المضافة (15٪ للمشغولات أو 0٪ للسبائك الاستثمارية المعفاة).',
    href: '/sa/calculators/gold',
    icon: '🧮',
    badge: 'الأكثر استخداماً',
  },
  {
    title: 'حاسبة البيع والشراء',
    description:
      'قارن بين السعر التقديري لشراء الذهب من المحلات والقيمة الاسترشادية لبيعه، مع توضيح شفاف للفروقات واستبعاد المصنعية عند البيع دون افتراض هوامش غير واقعية.',
    href: '/sa/calculators/buy-sell',
    icon: '💰',
    badge: 'استرشادي',
  },
  {
    title: 'حاسبة زكاة الذهب',
    description:
      'احسب مقدار الزكاة الواجبة شرعاً عند بلوغ النصاب (85 جرام ذهب خالص عيار 24 أو ما يعادله) ومرور الحول الهجري بنسبة 2.5٪، مع مراعاة الغرض من الاقتناء.',
    href: '/sa/calculators/zakat',
    icon: '🌙',
    badge: 'فقهي',
  },
];

export default function CalculatorsHubPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'الرئيسية', url: 'https://goldpriceplatform.com' },
          { name: 'السعودية', url: 'https://goldpriceplatform.com/sa' },
          { name: 'الحاسبات', url: 'https://goldpriceplatform.com/sa/calculators' },
        ]}
      />

      <div className="space-y-8">
        <div className="border-b border-surface-border pb-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold text-gold-500 bg-gold-100 px-2.5 py-0.5 rounded-full">
              أدوات مالية ذكية
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
            حاسبات الذهب في السعودية
          </h1>
          <p className="text-sm text-gray-600 mt-2 max-w-2xl leading-relaxed">
            مجموعة متكاملة من الحاسبات المتخصصة المصممة وفق القواعد المالية الرسمية والأنظمة الضريبية
            لهيئة الزكاة والضريبة والجمارك (ZATCA) والأحكام الشرعية لزكاة الذهب.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {calculators.map((calc) => (
            <div
              key={calc.href}
              className="bg-white rounded-xl border border-surface-border p-6 shadow-sm hover:border-gold-500/50 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-3xl" aria-hidden="true">
                    {calc.icon}
                  </span>
                  <span className="text-[11px] font-semibold text-navy-700 bg-gray-100 px-2 py-0.5 rounded">
                    {calc.badge}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-navy-900 mb-2">
                  {calc.title}
                </h2>
                <p className="text-xs text-gray-600 leading-relaxed mb-6">
                  {calc.description}
                </p>
              </div>

              <Link
                href={calc.href}
                className="w-full text-center py-2.5 px-4 rounded-lg bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 transition-colors"
              >
                استخدام الحاسبة ←
              </Link>
            </div>
          ))}
        </div>

        {/* Informational Guidance Box */}
        <div className="rounded-xl border border-surface-border bg-gray-50 p-6 text-xs text-gray-600 space-y-2 leading-relaxed">
          <h3 className="font-bold text-navy-900 text-sm">محددات الحساب والدقة</h3>
          <p>
            تعتمد جميع حاسبات المنصة على معادلات رياضية دقيقة معتمدة على سعر الأونصة العالمي وسعر الصرف
            الرسمي الثابت (1 USD = 3.75 SAR). الحسابات استرشادية بحتة ولا تُعد عرضاً ملزماً لشراء أو بيع
            الذهب في المحلات.
          </p>
        </div>
      </div>
    </>
  );
}
