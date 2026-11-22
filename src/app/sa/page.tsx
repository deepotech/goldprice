import React from 'react';
import type { Metadata } from 'next';
import { COUNTRIES } from '@/config/countries.config';
import { getSimulatedSaudiPriceState } from '@/domain/pricing/fixtures';

export const metadata: Metadata = {
  title: 'سعر الذهب اليوم في السعودية بيع وشراء عيار 21 و 24',
  description: 'شاشة حية لأسعار الذهب بالريال السعودي. تحديث فوري لجرام عيار 24، 22، 21، 18، والأونصة مع حاسبة المصنعية والضريبة الاسترشادية.',
  alternates: {
    canonical: 'https://goldpriceplatform.com/sa',
  },
};

export default function SaudiArabiaHomePage() {
  const country = COUNTRIES.SA;
  const priceState = getSimulatedSaudiPriceState();

  return (
    <div className="space-y-8">
      {/* Hero / Page Header */}
      <div className="border-b border-surface-border pb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-2xl">{country.display.flagEmoji}</span>
              <span className="text-xs font-semibold text-gold-600 bg-gold-100 px-2.5 py-0.5 rounded-full">
                السوق المعتمد
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
              سعر الذهب اليوم في {country.nameAr}
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              أسعار جرام الذهب بالريال السعودي ({country.currency.code}) والدولار الأمريكي وفق البورصة العالمية.
            </p>
          </div>

          {/* Status Badge */}
          <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-lg border border-surface-border text-xs shadow-sm self-start sm:self-auto">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
            <div>
              <p className="font-semibold text-navy-900">بيانات تجريبية (محاكاة)</p>
              <p className="text-[10px] text-gray-500 font-mono">
                آخر تحديث: {new Date(priceState.lastSuccessfulUpdate).toLocaleTimeString('ar-SA')}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Carats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {country.supportedCarats.slice(0, 4).map((carat) => {
          const caratInfo = priceState.carats[carat];
          const isPrimary = carat === country.display.primaryCarat;

          return (
            <div
              key={carat}
              className={`p-5 rounded-xl border transition-all ${
                isPrimary
                  ? 'bg-navy-900 text-white border-navy-800 shadow-md ring-1 ring-gold-500/50'
                  : 'bg-white text-navy-900 border-surface-border shadow-sm hover:border-gray-300'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded ${
                    isPrimary ? 'bg-gold-500 text-navy-900' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  عيار {carat}
                </span>
                {isPrimary && (
                  <span className="text-[10px] text-gold-400 font-medium">الأكثر تداولاً</span>
                )}
              </div>

              <div className="mt-2">
                <span className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {caratInfo.displayPricePerGram}
                </span>
                <span className={`text-xs mr-1 font-medium ${isPrimary ? 'text-gray-300' : 'text-gray-500'}`}>
                  {country.currency.symbolAr}
                </span>
              </div>

              <div className="mt-3 pt-3 border-t border-gray-200/20 text-[11px] text-gray-400 flex items-center justify-between">
                <span>سعر الجرام الخام</span>
                <span className="font-mono">
                  ${((caratInfo.rawPricePerGram / country.exchangeRate.officialPegRateToUSD!)).toFixed(2)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Global Spot & Currency Summary Card */}
      <div className="bg-white rounded-xl border border-surface-border p-6 shadow-sm">
        <h2 className="text-base font-bold text-navy-900 mb-4 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-gold-500"></span>
          بيانات الأونصة العالمية وسعر الصرف
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
          <div className="border-r-0 sm:border-r sm:border-surface-border sm:pr-4">
            <span className="text-xs text-gray-500 block">سعر أونصة الذهب عالمياً</span>
            <span className="text-xl font-bold font-mono text-navy-900 mt-1 block">
              ${priceState.spot.priceUSD.toFixed(2)} USD
            </span>
            <span className="text-[11px] text-gray-400 block mt-0.5">بورصة لندن للمعادن (LBMA)</span>
          </div>

          <div className="border-r-0 sm:border-r sm:border-surface-border sm:pr-4">
            <span className="text-xs text-gray-500 block">سعر الصرف المعتمد</span>
            <span className="text-xl font-bold font-mono text-navy-900 mt-1 block">
              1 USD = {country.exchangeRate.officialPegRateToUSD} SAR
            </span>
            <span className="text-[11px] text-gray-400 block mt-0.5">{country.exchangeRate.sourceName}</span>
          </div>

          <div>
            <span className="text-xs text-gray-500 block">ضريبة القيمة المضافة (ZATCA)</span>
            <span className="text-xl font-bold text-navy-900 mt-1 block">
              15% للمشغولات / 0% للسبائك
            </span>
            <span className="text-[11px] text-gray-400 block mt-0.5">وفق المادة 36 من اللائحة التنفيذية</span>
          </div>
        </div>
      </div>

      {/* Foundation Architecture Notice */}
      <div className="rounded-lg bg-navy-800/5 border border-navy-800/10 p-4 text-xs text-navy-800 leading-relaxed">
        <strong>ملاحظة مرحلة التأسيس (Phase 1):</strong> تم تجهيز هيكل المشروع بنجاح وفصل الحسابات الرياضية عن الواجهات، مع تهيئة بنية التوسع للدول وإعداد محولات الكاش والمزودات. سيتم تفعيل الأدوات التفاعلية المباشرة ومحرك الأسعار الحقيقي في المراحل اللاحقة فور اعتمادها.
      </div>
    </div>
  );
}
