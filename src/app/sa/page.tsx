/**
 * Saudi Arabia Gold Price Homepage (Phase 4B)
 * Server component — full polished homepage for the Saudi market.
 * Uses getMarketDisplayPrices which is fully isolated from raw providers.
 * Never displays simulated data as real live prices.
 */

import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getMarketDisplayPrices } from '@/lib/services/price-display.service';
import { GoldCalculator } from '@/components/calculators/GoldCalculator';
import { FAQPageJsonLd, BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { COUNTRIES } from '@/config/countries.config';

export const metadata: Metadata = {
  title: 'سعر الذهب اليوم في السعودية بيع وشراء عيار 21 و24 و22',
  description:
    'أسعار الذهب اليوم بالريال السعودي للعيار 24 والعيار 21 والعيار 22. سعر جرام الذهب لحظياً مع حاسبة المصنعية وضريبة القيمة المضافة ومحكمة التسعير وفق بورصة لندن للمعادن.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/sa',
  },
  openGraph: {
    type: 'website',
    locale: 'ar_SA',
    url: 'https://goldpriceplatform.com/sa',
    title: 'سعر الذهب اليوم في السعودية | عيار 21 و24 و22 بالريال',
    description:
      'تابع سعر الذهب اليوم في السعودية بالريال السعودي للعيار 21 والعيار 24. حاسبة المصنعية، تقدير الشراء والبيع، زكاة الذهب وفق الفقه الإسلامي.',
    siteName: 'منصة أسعار الذهب',
  },
};

const faqItems = [
  {
    question: 'كيف يُحسب سعر جرام الذهب في السعودية؟',
    answer:
      'يُحسب سعر جرام الذهب بقسمة سعر أونصة الذهب بالدولار على 31.1035 (عدد الجرامات في الأونصة)، ثم ضرب الناتج في سعر الصرف الرسمي (3.75 ريال للدولار الواحد)، ثم ضرب النتيجة في درجة نقاء العيار المطلوب.',
  },
  {
    question: 'ما الفرق بين سعر جرام العيار 21 والعيار 24؟',
    answer:
      'العيار 24 هو ذهب خالص بنسبة 99.9٪، وهو الأعلى سعراً. العيار 21 يمثل 87.5٪ نقاء (21 جزءاً من 24 جزءاً ذهباً خالصاً)، وهو الأكثر شيوعاً في مشغولات المملكة.',
  },
  {
    question: 'هل يشمل السعر المعروض ضريبة القيمة المضافة؟',
    answer:
      'الأسعار المعروضة في الجداول هي أسعار الجرام الخام (الذهب دون مصنعية). تُطبق ضريبة القيمة المضافة 15٪ على المشغولات الذهبية وفق المادة 36 من اللائحة التنفيذية لنظام ضريبة القيمة المضافة (قرار هيئة الزكاة والضريبة والجمارك). السبائك الاستثمارية المعتمدة معفاة من الضريبة.',
  },
  {
    question: 'ما المقصود بسعر الصرف الرسمي للريال السعودي؟',
    answer:
      'الريال السعودي مرتبط بالدولار الأمريكي بسعر ثابت يبلغ 3.75 ريال للدولار الواحد منذ عام 1986 وفق سياسة مؤسسة النقد العربي السعودي (ساما). هذا السعر مستقر ولا يتأثر بتقلبات العملات.',
  },
  {
    question: 'كيف أحسب زكاة الذهب؟',
    answer:
      'تجب الزكاة على الذهب إذا بلغ النصاب (85 جراماً من الذهب الخالص عيار 24 أو ما يعادله)، واكتمل الحول الهجري (سنة قمرية كاملة). المعدل المعتمد 2.5٪ من القيمة السوقية. يمكنك استخدام حاسبة الزكاة في المنصة للاطلاع على التفاصيل. وتجدر الإشارة بأن هذه الحاسبة استرشادية وينصح بالرجوع للجهات الدينية المختصة.',
  },
  {
    question: 'هل بيانات الأسعار فورية (لحظية)؟',
    answer:
      'تعمل المنصة على استقاء بيانات مباشرة من مزودين موثوقين. تعتمد حالة البيانات الموضحة أعلى الصفحة على جودة الاتصال بالمزود: "مباشر" (آخر 120 ثانية)، "متأخر" (15-30 دقيقة)، "قديم" (أكثر من 30 دقيقة)، أو "غير متاح" في حال انقطاع الاتصال.',
  },
];

export default async function SaudiArabiaHomePage() {
  const marketData = await getMarketDisplayPrices('SA');
  const country = COUNTRIES.SA;

  const statusColorClasses = {
    green: 'bg-emerald-500',
    amber: 'bg-amber-500',
    red: 'bg-red-500',
    blue: 'bg-blue-500',
    gray: 'bg-gray-400',
  };

  const statusBadgeClasses = {
    green: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    amber: 'border-amber-200 bg-amber-50 text-amber-800',
    red: 'border-red-200 bg-red-50 text-red-800',
    blue: 'border-blue-200 bg-blue-50 text-blue-800',
    gray: 'border-gray-200 bg-gray-50 text-gray-600',
  };

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'الرئيسية', url: 'https://goldpriceplatform.com' },
          { name: 'السعودية', url: 'https://goldpriceplatform.com/sa' },
        ]}
      />
      <FAQPageJsonLd items={faqItems} />

      <div className="space-y-10">
        {/* ── SECTION 1: Hero ───────────────────────────────────────── */}
        <section>
          <div className="border-b border-surface-border pb-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-2xl" aria-hidden="true">{country.display.flagEmoji}</span>
                  <span className="text-xs font-semibold text-gold-500 bg-gold-100 px-2.5 py-0.5 rounded-full">
                    المملكة العربية السعودية
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight leading-tight">
                  أسعار الذهب اليوم في السعودية
                </h1>
                <p className="text-sm text-gray-600 mt-1.5 max-w-xl">
                  سعر جرام الذهب بالريال السعودي للعيار 24 والعيار 21 والعيار 22، محسوباً وفق بورصة
                  لندن للمعادن (LBMA) وسعر الصرف الرسمي لمؤسسة النقد.
                </p>
              </div>

              {/* Status Badge */}
              <div
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg border text-xs self-start shrink-0 ${statusBadgeClasses[marketData.statusColor]}`}
                role="status"
                aria-live="polite"
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${statusColorClasses[marketData.statusColor]} ${marketData.isSimulated ? 'animate-pulse' : ''}`}
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">{marketData.statusLabelAr}</p>
                  <p className="text-[10px] opacity-75 mt-0.5 font-mono">{marketData.formattedTimestampAr}</p>
                </div>
              </div>
            </div>

            {/* Simulation Notice */}
            {marketData.isSimulated && (
              <div
                className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex items-start gap-2"
                role="alert"
              >
                <span className="text-base mt-0.5" aria-hidden="true">⚠️</span>
                <span>
                  <strong>بيانات تجريبية — ليست أسعار تداول فعلية:</strong> الأرقام الموضحة أدناه هي
                  أرقام محاكاة لأغراض اختبار النظام وبناء الواجهة. لا تستخدمها في قرارات الشراء أو البيع.
                </span>
              </div>
            )}

            {/* Unavailable Notice */}
            {!marketData.isAvailable && !marketData.isSimulated && (
              <div
                className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-xs text-gray-600 flex items-start gap-2"
                role="alert"
              >
                <span className="text-base mt-0.5" aria-hidden="true">ℹ️</span>
                <span>
                  <strong>بيانات الأسعار غير متاحة حالياً.</strong> نعمل على تفعيل الاتصال بمزود الأسعار.
                  يرجى المراجعة لاحقاً.
                </span>
              </div>
            )}

            {/* Market Closed Notice */}
            {marketData.isMarketClosed && (
              <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-xs text-gray-600 flex items-start gap-2">
                <span className="text-base mt-0.5" aria-hidden="true">🌙</span>
                <span>
                  <strong>البورصة العالمية مغلقة حالياً.</strong> تغلق بورصة لندن للمعادن يوم الجمعة
                  الساعة 21:00 (بتوقيت لندن) وتعود للعمل يوم الأحد الساعة 22:00. الأسعار المعروضة
                  هي آخر سعر إغلاق.
                </span>
              </div>
            )}
          </div>
        </section>

        {/* ── SECTION 2: Carat Price Grid ──────────────────────────── */}
        <section aria-labelledby="carat-prices-heading">
          <h2 id="carat-prices-heading" className="text-base font-bold text-navy-900 mb-4 flex items-center gap-2">
            <span className="w-1 h-5 rounded-full bg-gold-500 inline-block" aria-hidden="true" />
            أسعار جرام الذهب حسب العيار
          </h2>

          {marketData.isAvailable ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {country.supportedCarats.map((carat) => {
                const caratData = marketData.carats[carat];
                const isPrimary = carat === country.display.primaryCarat;

                return (
                  <div
                    key={carat}
                    className={`relative p-4 rounded-xl border transition-all ${
                      isPrimary
                        ? 'bg-navy-900 text-white border-navy-800 shadow-md ring-1 ring-gold-500/40'
                        : 'bg-white text-navy-900 border-surface-border shadow-sm hover:border-gray-300'
                    }`}
                  >
                    {isPrimary && (
                      <span className="absolute -top-2 right-3 text-[10px] font-bold bg-gold-500 text-navy-900 px-2 py-0.5 rounded-full">
                        الأكثر تداولاً
                      </span>
                    )}
                    <div className="flex items-center justify-between mb-3">
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded ${
                          isPrimary ? 'bg-gold-500/20 text-gold-400' : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        عيار {carat}
                      </span>
                      <span className={`text-[10px] font-mono opacity-60 ${isPrimary ? 'text-gray-300' : 'text-gray-500'}`}>
                        {((carat / 24) * 100).toFixed(1)}٪
                      </span>
                    </div>

                    <div className="mt-1">
                      <span className="text-2xl font-extrabold tracking-tight font-mono">
                        {caratData?.priceFormatted ?? '—'}
                      </span>
                      <span className={`text-xs mr-1 font-medium ${isPrimary ? 'text-gray-300' : 'text-gray-500'}`}>
                        {country.currency.symbolAr}
                      </span>
                    </div>

                    <div className={`mt-3 pt-3 border-t text-[11px] flex items-center justify-between ${isPrimary ? 'border-white/10 text-gray-400' : 'border-surface-border text-gray-400'}`}>
                      <span>للجرام</span>
                      {caratData && (
                        <span className="font-mono opacity-75">
                          ${caratData.rawPriceUSD.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-surface-border bg-gray-50 p-8 text-center text-gray-500 text-sm">
              <p className="text-3xl mb-3" aria-hidden="true">📊</p>
              <p className="font-medium text-gray-700">بيانات الأسعار غير متاحة حالياً</p>
              <p className="text-xs mt-1 text-gray-400">سيتم عرض أسعار الجرام فور الاتصال بمزود الأسعار</p>
            </div>
          )}

          <p className="text-[11px] text-gray-400 mt-3 text-left ltr">
            * الأسعار بالريال السعودي للجرام الواحد. {marketData.isSimulated ? 'بيانات محاكاة — ليست أسعار فعلية.' : 'مصدر: ' + marketData.sourceProvider}
          </p>
        </section>

        {/* ── SECTION 3: Global Summary Card ───────────────────────── */}
        <section aria-labelledby="market-summary-heading">
          <div className="bg-white rounded-xl border border-surface-border p-5 shadow-sm">
            <h2 id="market-summary-heading" className="text-sm font-bold text-navy-900 mb-4 flex items-center gap-2">
              <span className="w-1 h-4 rounded-full bg-navy-700 inline-block" aria-hidden="true" />
              مؤشرات السوق العالمي وسعر الصرف
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-sm divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-surface-border">
              <div className="pt-4 sm:pt-0 sm:pl-4">
                <span className="text-xs text-gray-500 block">سعر الأونصة العالمي</span>
                {marketData.isAvailable ? (
                  <>
                    <span className="text-xl font-bold font-mono text-navy-900 mt-1 block">
                      ${marketData.ouncePriceUSD.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-[11px] text-gray-400 block mt-0.5">دولار أمريكي / أونصة ترويه</span>
                  </>
                ) : (
                  <span className="text-xl font-bold text-gray-300 mt-1 block">— USD</span>
                )}
              </div>

              <div className="pt-4 sm:pt-0 sm:px-4">
                <span className="text-xs text-gray-500 block">
                  {marketData.fxMetadata?.fxConversionMethod === 'PROVIDER_OBSERVED'
                    ? 'سعر الصرف اليومي (FX)'
                    : 'سعر الصرف المرجعي'}
                </span>
                <span className="text-xl font-bold font-mono text-navy-900 mt-1 block">
                  1 USD = {marketData.usdToSarRate.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')} {marketData.currencyCode}
                </span>
                <span className="text-[11px] text-gray-400 block mt-0.5">
                  {marketData.fxMetadata
                    ? `المصدر: ${marketData.fxMetadata.fxProvider} • تحديث FX: ${marketData.formattedFxTimestampAr ?? 'غير محدد'}`
                    : 'سعر صرف مرجعي يومي — غير فوري'}
                </span>
                <a
                  href="https://www.exchangerate-api.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-navy-700 hover:text-gold-600 underline underline-offset-2 inline-block mt-1"
                >
                  Rates By Exchange Rate API
                </a>
              </div>

              <div className="pt-4 sm:pt-0 sm:pr-4">
                <span className="text-xs text-gray-500 block">ضريبة القيمة المضافة (ZATCA)</span>
                <span className="text-xl font-bold text-navy-900 mt-1 block">15٪ / 0٪</span>
                <span className="text-[11px] text-gray-400 block mt-0.5">المشغولات 15٪ — السبائك الاستثمارية 0٪</span>
              </div>
            </div>
          </div>
        </section>

        {/* ── SECTION 4: Compact Gold Calculator ───────────────────── */}
        <section aria-labelledby="calculator-heading">
          <div className="bg-white rounded-xl border border-surface-border shadow-sm overflow-hidden">
            <div className="px-5 pt-5 pb-3 border-b border-surface-border flex items-center justify-between flex-wrap gap-2">
              <h2 id="calculator-heading" className="text-base font-bold text-navy-900 flex items-center gap-2">
                <span className="text-gold-500 text-lg" aria-hidden="true">🧮</span>
                حاسبة سعر الذهب
              </h2>
              <Link
                href="/sa/calculators/gold"
                className="text-xs text-navy-700 underline underline-offset-2 hover:text-gold-500 transition-colors"
              >
                الحاسبة الكاملة ←
              </Link>
            </div>
            <div className="p-5">
              <GoldCalculator
                initialSpotPriceUSD={marketData.isAvailable ? marketData.spotPriceUSD : undefined}
                isSimulated={marketData.isSimulated}
                compact={true}
              />
            </div>
          </div>
        </section>

        {/* ── SECTION 5: History Preview ────────────────────────────── */}
        <section aria-labelledby="history-preview-heading">
          <div className="bg-white rounded-xl border border-surface-border p-5 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
              <h2 id="history-preview-heading" className="text-base font-bold text-navy-900 flex items-center gap-2">
                <span className="text-navy-600 text-lg" aria-hidden="true">📈</span>
                تاريخ أسعار الذهب
              </h2>
              <Link
                href="/sa/gold-price-history"
                className="text-xs text-navy-700 underline underline-offset-2 hover:text-gold-500 transition-colors"
              >
                عرض كامل السجل ←
              </Link>
            </div>
            <div className="rounded-lg border border-surface-border bg-gray-50 p-6 text-center text-sm text-gray-500">
              <p className="text-3xl mb-2" aria-hidden="true">🗂️</p>
              <p className="font-medium text-gray-600">لا توجد سجلات تاريخية متاحة حالياً</p>
              <p className="text-xs mt-1 text-gray-400">
                سيبدأ جمع البيانات التاريخية فور تفعيل الاتصال بقاعدة البيانات ومزود الأسعار.
              </p>
              <Link
                href="/sa/gold-price-history"
                className="inline-block mt-3 text-xs text-navy-700 underline hover:text-gold-500"
              >
                تفصيل أكثر عن صفحة التاريخ
              </Link>
            </div>
          </div>
        </section>

        {/* ── SECTION 6: Educational Content ───────────────────────── */}
        <section aria-labelledby="educational-heading">
          <h2 id="educational-heading" className="text-base font-bold text-navy-900 mb-4 flex items-center gap-2">
            <span className="w-1 h-5 rounded-full bg-navy-700 inline-block" aria-hidden="true" />
            معلومات ذهبية مفيدة
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Card 1 */}
            <article className="bg-white rounded-xl border border-surface-border p-5 shadow-sm space-y-2">
              <h3 className="font-bold text-navy-900 text-sm flex items-center gap-1.5">
                <span aria-hidden="true">💡</span> كيف يُحسب سعر الجرام؟
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                يُستمد سعر الجرام من سعر الأونصة العالمية (troy ounce = 31.1035 جم). يُضرب سعر الأونصة
                بالدولار في سعر الصرف الرسمي (3.75) ثم يُقسم على 31.1035 للحصول على سعر جرام الذهب
                الخالص (عيار 24). لحساب عيارات أقل تُضرب النتيجة في معامل النقاء (مثلاً: 21/24 = 0.875
                للعيار 21).
              </p>
            </article>

            {/* Card 2 */}
            <article className="bg-white rounded-xl border border-surface-border p-5 shadow-sm space-y-2">
              <h3 className="font-bold text-navy-900 text-sm flex items-center gap-1.5">
                <span aria-hidden="true">🏷️</span> مصنعية الذهب في السعودية
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                المصنعية (أجرة الصنعة) هي تكلفة تحويل الذهب الخام إلى مجوهرات أو منتجات، وتتراوح
                بين 5٪ و20٪ من قيمة الذهب الخام حسب نوع المنتج ودقة التصنيع. لا تُحتسب في سعر جرام
                الذهب المنشور، لأنها تتفاوت بين المحلات. استخدم الحاسبة لتقدير السعر النهائي مع المصنعية.
              </p>
            </article>

            {/* Card 3 */}
            <article className="bg-white rounded-xl border border-surface-border p-5 shadow-sm space-y-2">
              <h3 className="font-bold text-navy-900 text-sm flex items-center gap-1.5">
                <span aria-hidden="true">📋</span> ضريبة القيمة المضافة على الذهب
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                وفق المادة 36 من اللائحة التنفيذية لنظام ضريبة القيمة المضافة (قرار الهيئة العامة للزكاة
                والضريبة والجمارك)، تُعفى السبائك والمسكوكات الذهبية الاستثمارية (نقاء ≥ 99٪) من
                الضريبة. في المقابل، تخضع المشغولات الذهبية للضريبة بنسبة 15٪ على إجمالي القيمة
                (الذهب + المصنعية).
              </p>
            </article>

            {/* Card 4 */}
            <article className="bg-white rounded-xl border border-surface-border p-5 shadow-sm space-y-2">
              <h3 className="font-bold text-navy-900 text-sm flex items-center gap-1.5">
                <span aria-hidden="true">⚖️</span> جدول عيارات الذهب ونسب النقاء
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed mb-3">
                نسبة الذهب الخالص في كل عيار:
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead>
                    <tr className="border-b border-surface-border text-gray-500">
                      <th className="pb-1.5 font-medium">العيار</th>
                      <th className="pb-1.5 font-medium">النقاء</th>
                      <th className="pb-1.5 font-medium">الاستخدام الشائع</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border text-gray-700">
                    <tr><td className="py-1.5 font-mono font-bold">24K</td><td>99.9٪</td><td>سبائك — استثمار</td></tr>
                    <tr><td className="py-1.5 font-mono font-bold">22K</td><td>91.6٪</td><td>مجوهرات عالية</td></tr>
                    <tr><td className="py-1.5 font-mono font-bold">21K</td><td>87.5٪</td><td>مجوهرات (الأكثر شيوعاً)</td></tr>
                    <tr><td className="py-1.5 font-mono font-bold">18K</td><td>75.0٪</td><td>مجوهرات متينة</td></tr>
                    <tr><td className="py-1.5 font-mono font-bold">14K</td><td>58.3٪</td><td>مجوهرات اقتصادية</td></tr>
                  </tbody>
                </table>
              </div>
            </article>
          </div>
        </section>

        {/* ── SECTION 7: FAQ ────────────────────────────────────────── */}
        <section aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-base font-bold text-navy-900 mb-4 flex items-center gap-2">
            <span className="w-1 h-5 rounded-full bg-gold-500 inline-block" aria-hidden="true" />
            أسئلة شائعة عن أسعار الذهب
          </h2>
          <div className="space-y-3">
            {faqItems.map((item, idx) => (
              <details
                key={idx}
                className="bg-white rounded-xl border border-surface-border shadow-sm group"
              >
                <summary className="px-5 py-4 cursor-pointer text-sm font-semibold text-navy-900 list-none flex items-center justify-between gap-3 select-none">
                  <span>{item.question}</span>
                  <span
                    className="shrink-0 text-gold-500 text-lg leading-none group-open:rotate-180 transition-transform"
                    aria-hidden="true"
                  >
                    ▾
                  </span>
                </summary>
                <div className="px-5 pb-4 text-xs text-gray-600 leading-relaxed border-t border-surface-border pt-3">
                  {item.answer}
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* ── SECTION 8: Tools Navigation ──────────────────────────── */}
        <section aria-labelledby="tools-heading">
          <h2 id="tools-heading" className="text-base font-bold text-navy-900 mb-4 flex items-center gap-2">
            <span className="w-1 h-5 rounded-full bg-navy-700 inline-block" aria-hidden="true" />
            أدوات المنصة
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Link
              href="/sa/calculators/buy-sell"
              className="bg-white rounded-xl border border-surface-border p-4 shadow-sm hover:border-gold-500/50 hover:shadow-md transition-all group"
            >
              <div className="text-2xl mb-2" aria-hidden="true">💰</div>
              <h3 className="font-bold text-navy-900 text-sm mb-1">حاسبة البيع والشراء</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                قدّر السعر الاسترشادي للشراء والبيع مع توضيح الفرق والضريبة.
              </p>
              <span className="text-xs text-gold-500 font-semibold mt-2 inline-block group-hover:underline">
                فتح الحاسبة ←
              </span>
            </Link>

            <Link
              href="/sa/calculators/zakat"
              className="bg-white rounded-xl border border-surface-border p-4 shadow-sm hover:border-gold-500/50 hover:shadow-md transition-all group"
            >
              <div className="text-2xl mb-2" aria-hidden="true">🌙</div>
              <h3 className="font-bold text-navy-900 text-sm mb-1">حاسبة زكاة الذهب</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                احسب زكاة الذهب وفق النصاب والحول والعيار مع التوضيح الفقهي الكامل.
              </p>
              <span className="text-xs text-gold-500 font-semibold mt-2 inline-block group-hover:underline">
                فتح الحاسبة ←
              </span>
            </Link>

            <Link
              href="/sa/gold-price-history"
              className="bg-white rounded-xl border border-surface-border p-4 shadow-sm hover:border-gold-500/50 hover:shadow-md transition-all group"
            >
              <div className="text-2xl mb-2" aria-hidden="true">📉</div>
              <h3 className="font-bold text-navy-900 text-sm mb-1">تاريخ أسعار الذهب</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                تصفح السجل التاريخي لأسعار الذهب في السعودية يومياً وأسبوعياً وشهرياً.
              </p>
              <span className="text-xs text-gold-500 font-semibold mt-2 inline-block group-hover:underline">
                عرض التاريخ ←
              </span>
            </Link>
          </div>
        </section>

        {/* ── LEGAL FOOTER NOTE ─────────────────────────────────────── */}
        <div className="rounded-lg border border-surface-border bg-gray-50 px-5 py-4 text-[11px] text-gray-500 leading-relaxed">
          <strong className="text-gray-700">تنبيه قانوني مهم:</strong> المعلومات والأسعار المعروضة
          على هذه الصفحة هي لأغراض إعلامية واسترشادية فقط وليست نصيحة مالية أو ضريبية أو دينية
          معتمدة. يُنصح بمراجعة جهة موثوقة ومتخصصة قبل اتخاذ أي قرار استثماري.{' '}
          <Link href="/disclaimer" className="underline hover:text-navy-700">
            اقرأ إخلاء المسؤولية الكامل
          </Link>.
        </div>
      </div>
    </>
  );
}
