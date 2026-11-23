/**
 * Historical Gold Prices Page (Phase 4F)
 * Server Component with graceful empty state handling when real database is unconfigured.
 * Strictly adheres to DATA_QUALITY_POLICY: never fabricate historical chart points or prices.
 */

import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { COUNTRIES } from '@/config/countries.config';
import { formatSaudiDateTime } from '@/lib/services/price-display.service';

export const metadata: Metadata = {
  title: 'سجل وتاريخ أسعار الذهب في السعودية | أرشيف الأسعار',
  description:
    'أرشيف وسجل أسعار الذهب التاريخية في المملكة العربية السعودية بالريال السعودي والدولار لجميع العيارات 24، 22، 21، 18، والأونصة مع تتبع حركات السوق.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/sa/gold-price-history',
  },
};

interface HistoryRecord {
  id: string;
  timestamp: string;
  ouncePriceUSD: number;
  carat24SAR: number;
  carat21SAR: number;
  carat18SAR: number;
  source: string;
}

async function getHistoricalData(): Promise<{ records: HistoryRecord[]; isDbConnected: boolean }> {
  // In Phase 4, persistent PostgreSQL is not connected in production, so we inspect if real records exist
  // We do not fabricate fake historical trends.
  return {
    records: [],
    isDbConnected: false,
  };
}

export default async function GoldPriceHistoryPage() {
  const { records, isDbConnected } = await getHistoricalData();
  const country = COUNTRIES.SA;

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'الرئيسية', url: 'https://goldpriceplatform.com' },
          { name: 'السعودية', url: 'https://goldpriceplatform.com/sa' },
          { name: 'سجل الأسعار التاريخية', url: 'https://goldpriceplatform.com/sa/gold-price-history' },
        ]}
      />

      <div className="space-y-8">
        {/* Header */}
        <div className="border-b border-surface-border pb-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold text-gold-500 bg-gold-100 px-2.5 py-0.5 rounded-full">
              الأرشيف السعري
            </span>
            <span className="text-xs text-gray-500">
              {country.nameAr} ({country.currency.code})
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
            سجل وتاريخ أسعار الذهب في السعودية
          </h1>
          <p className="text-sm text-gray-600 mt-2 max-w-2xl leading-relaxed">
            تتبع حركة أسعار الذهب التاريخية لجميع العيارات الرئيسية (24، 22، 21، 18) مع توثيق شفاف
            لمصادر البيانات وأوقات التسجيل وفق التوقيت المحلي لمدينة الرياض.
          </p>
        </div>

        {/* Database Status Alert */}
        {!isDbConnected && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900 flex items-start gap-3">
            <span className="text-xl shrink-0" aria-hidden="true">
              ⚠️
            </span>
            <div className="space-y-1">
              <p className="font-bold text-sm">حالة الأرشيف التاريخي: قيد التجميع</p>
              <p className="leading-relaxed text-amber-800">
                لم يتم ربط قاعدة بيانات PostgreSQL الدائمة لتخزين السلاسل الزمنية حتى الآن (وفق نتائج تدقيق البنية التحتية).
                التزاماً بسياسة جودة البيانات والنزاهة، ترفض المنصة اختلاق أو توليد منحنيات بيانية ورسوم وهمية.
              </p>
            </div>
          </div>
        )}

        {/* Historical Records Table or Empty State */}
        {records.length > 0 ? (
          <div className="bg-white rounded-xl border border-surface-border shadow-sm overflow-hidden">
            <div className="p-5 border-b border-surface-border flex items-center justify-between">
              <h2 className="text-sm font-bold text-navy-900">سجل الأسعار المسجلة</h2>
              <span className="text-xs text-gray-500">{records.length} سجل متاح</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-gray-50 border-b border-surface-border text-gray-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">التاريخ والتوقيت</th>
                    <th className="py-3 px-4 font-semibold">الأونصة (USD)</th>
                    <th className="py-3 px-4 font-semibold">عيار 24 (SAR)</th>
                    <th className="py-3 px-4 font-semibold">عيار 21 (SAR)</th>
                    <th className="py-3 px-4 font-semibold">عيار 18 (SAR)</th>
                    <th className="py-3 px-4 font-semibold">المصدر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-gray-50/50">
                      <td className="py-3 px-4 font-mono">{formatSaudiDateTime(r.timestamp)}</td>
                      <td className="py-3 px-4 font-mono">${r.ouncePriceUSD.toFixed(2)}</td>
                      <td className="py-3 px-4 font-mono font-bold">{r.carat24SAR.toFixed(2)} ر.س</td>
                      <td className="py-3 px-4 font-mono font-bold text-navy-900">{r.carat21SAR.toFixed(2)} ر.س</td>
                      <td className="py-3 px-4 font-mono">{r.carat18SAR.toFixed(2)} ر.س</td>
                      <td className="py-3 px-4 text-gray-500">{r.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-surface-border p-12 text-center shadow-sm">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center text-2xl">
              📊
            </div>
            <h2 className="text-lg font-bold text-navy-900 mb-2">لا توجد بيانات تاريخية متاحة حالياً</h2>
            <p className="text-xs text-gray-600 max-w-md mx-auto leading-relaxed mb-6">
              تبدأ المنصة بأرشفة الأسعار لحظة تفعيل الربط الحي وحفظ قراءات الأسعار الدورية في قاعدة البيانات.
              يمكنك الاطلاع على الأسعار الحالية أو استخدام الحاسبات.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/sa"
                className="px-5 py-2.5 rounded-lg bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 transition-colors"
              >
                الأسعار الحالية ←
              </Link>
              <Link
                href="/sa/calculators"
                className="px-5 py-2.5 rounded-lg bg-gray-100 text-navy-900 text-xs font-semibold hover:bg-gray-200 transition-colors"
              >
                حاسبات الذهب
              </Link>
            </div>
          </div>
        )}

        {/* Informational Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-surface-border p-5 shadow-sm space-y-2">
            <h3 className="font-bold text-navy-900 text-sm flex items-center gap-2">
              <span>📅</span> أهمية السجل التاريخي للمستثمر
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              يساعد رصد متوسطات أسعار الذهب الأسبوعية والشهرية المستثمرين على تحديد نقاط الدخول المناسبة
              ومقارنة أداء الذهب كأداة تحوط ضد التضخم في مواجهة الأدوات الاستثمارية الأخرى.
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-border p-5 shadow-sm space-y-2">
            <h3 className="font-bold text-navy-900 text-sm flex items-center gap-2">
              <span>🔒</span> سياسة حماية البيانات والموثوقية
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              تلتزم منصة أسعار الذهب بعدم توليد أي بيانات تاريخية وهمية، وتوثق وقت كل قراءة بالثانية
              مع الإشارة الصريحة للمصدر ومعامل التحويل المطبق وقت التسجيل.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
