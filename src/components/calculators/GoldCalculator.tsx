'use client';

import React, { useState, useId } from 'react';
import { SupportedCarat } from '@/config/countries.config';
import { calculatePureGoldPrice, calculateEstimatedRetailPrice } from '@/domain/pricing/calculator';
import { COUNTRIES } from '@/config/countries.config';
import { ProductClassification } from '@/domain/pricing/types';
import { Calculator, RotateCcw, ShieldAlert, Sparkles } from 'lucide-react';

interface GoldCalculatorProps {
  initialSpotPriceUSD?: number;
  initialCarat?: SupportedCarat;
  compact?: boolean;
  isSimulated?: boolean;
}

export function GoldCalculator({
  initialSpotPriceUSD = 2700.5,
  initialCarat = 21,
  compact = false,
  isSimulated = false,
}: GoldCalculatorProps) {
  const [carat, setCarat] = useState<SupportedCarat>(initialCarat);
  const [weightInput, setWeightInput] = useState<string>('10');
  const [makingChargeInput, setMakingChargeInput] = useState<string>('25');
  const [classification, setClassification] = useState<ProductClassification>('RETAIL_JEWELLERY');
  const [isCertifiedTradable, setIsCertifiedTradable] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const caratSelectId = useId();
  const weightInputId = useId();
  const classificationSelectId = useId();
  const makingChargeInputId = useId();

  // Validate inputs
  const weight = parseFloat(weightInput);
  const makingCharge = parseFloat(makingChargeInput) || 0;

  let calculationResult: ReturnType<typeof calculateEstimatedRetailPrice> | null = null;

  if (isNaN(weight) || weight <= 0) {
    // Invalid weight
  } else if (makingCharge < 0) {
    // Invalid making charge
  } else {
    try {
      const pureGold = calculatePureGoldPrice(
        initialSpotPriceUSD,
        COUNTRIES.SA.exchangeRate.officialPegRateToUSD || 3.75,
        'SAR'
      );

      calculationResult = calculateEstimatedRetailPrice({
        weightGrams: weight,
        carat,
        pureGold,
        country: COUNTRIES.SA,
        makingChargePerGram: classification === 'INVESTMENT_BULLION' ? 0 : makingCharge,
        classification,
        isCertifiedTradable,
      });
    } catch (err: unknown) {
      // Handled gracefully
    }
  }

  const handleReset = () => {
    setCarat(21);
    setWeightInput('10');
    setMakingChargeInput('25');
    setClassification('RETAIL_JEWELLERY');
    setErrorMessage(null);
  };

  const handleWeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setWeightInput(val);
    const parsed = parseFloat(val);
    if (val === '') {
      setErrorMessage('يرجى إدخال وزن الذهب بالجرام.');
    } else if (isNaN(parsed) || parsed <= 0) {
      setErrorMessage('يجب أن يكون الوزن رقماً موجباً أكبر من الصفر.');
    } else if (parsed > 100000) {
      setErrorMessage('الحد الأقصى للوزن هو 100,000 جرام.');
    } else {
      setErrorMessage(null);
    }
  };

  return (
    <div className={`bg-white rounded-xl border border-surface-border shadow-sm overflow-hidden ${compact ? 'p-5' : 'p-6 md:p-8'}`}>
      <div className="flex items-center justify-between pb-4 border-b border-surface-border mb-6">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-gold-100 text-gold-700 flex items-center justify-center">
            <Calculator className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-navy-900">
              {compact ? 'حاسبة سعر الذهب السريعة' : 'حاسبة الذهب والمصنعية والضريبة الشاملة'}
            </h2>
            <p className="text-xs text-slate-500">
              احتساب القيمة وفق سعر السوق الحالي بالريال السعودي (SAR)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="text-xs text-slate-500 hover:text-navy-900 flex items-center gap-1 transition-colors px-2 py-1 rounded hover:bg-slate-100"
          title="إعادة التعيين"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">إعادة ضبط</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Controls Column */}
        <div className="space-y-4">
          {/* Carat Selector */}
          <div>
            <label htmlFor={caratSelectId} className="block text-xs font-bold text-navy-900 mb-1.5">
              اختر العيار:
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {([24, 22, 21, 18, 14] as SupportedCarat[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCarat(c)}
                  className={`py-2 px-1 text-xs font-bold rounded-lg border transition-all ${
                    carat === c
                      ? 'bg-navy-900 text-gold-400 border-navy-900 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {c}K
                </button>
              ))}
            </div>
          </div>

          {/* Weight Input */}
          <div>
            <label htmlFor={weightInputId} className="block text-xs font-bold text-navy-900 mb-1.5">
              الوزن بالجرام:
            </label>
            <div className="relative">
              <input
                id={weightInputId}
                type="number"
                min="0.01"
                step="any"
                value={weightInput}
                onChange={handleWeightChange}
                placeholder="مثال: 10.5"
                className={`w-full px-3 py-2.5 text-sm rounded-lg border bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold-400 transition-colors font-mono ${
                  errorMessage ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
                }`}
                aria-describedby={errorMessage ? 'weight-error' : undefined}
              />
              <span className="absolute left-3 top-2.5 text-xs text-slate-400 pointer-events-none">
                جم
              </span>
            </div>
            {errorMessage && (
              <p id="weight-error" className="text-xs text-rose-600 mt-1 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{errorMessage}</span>
              </p>
            )}
          </div>

          {/* Product Type (Jewellery vs Bullion) */}
          {!compact && (
            <div>
              <label htmlFor={classificationSelectId} className="block text-xs font-bold text-navy-900 mb-1.5">
                نوع القطعة والصفة الضريبية:
              </label>
              <select
                id={classificationSelectId}
                value={classification}
                onChange={(e) => setClassification(e.target.value as ProductClassification)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold-400"
              >
                <option value="RETAIL_JEWELLERY">مشغولات وحلي ذهبية (تخضع لضريبة 15% على القيمة الإجمالية والمصنعية)</option>
                <option value="INVESTMENT_BULLION">سبائك أو عملات استثمارية (تخضع لنسبة 0% للمؤهلة عيار 24 بشهادة معتمدة)</option>
              </select>
            </div>
          )}

          {/* Certification Checkbox for Bullion */}
          {classification === 'INVESTMENT_BULLION' && (
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={isCertifiedTradable}
                  onChange={(e) => setIsCertifiedTradable(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                />
                <div>
                  <span className="font-bold text-navy-900 block">
                    شهادة نقاء معتمدة وختم تداول دولي (Assay Certificate)
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5 leading-relaxed">
                    شرط إلزامي للخضوع لنسبة الصفر (0%) وفق المادة 36 من لائحة ZATCA. في حال عدم توفرها أو عدم التيقن، تُعامل السلعة احترازياً بالضريبة الأساسية 15% لحين إثبات الأهلية.
                  </span>
                </div>
              </label>
            </div>
          )}

          {/* Making Charge Input (hidden if bullion) */}
          {classification === 'RETAIL_JEWELLERY' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor={makingChargeInputId} className="block text-xs font-bold text-navy-900">
                  المصنعية التقديرية (ريال لكل جرام):
                </label>
                <span className="text-[11px] text-slate-400">اختياري</span>
              </div>
              <div className="relative">
                <input
                  id={makingChargeInputId}
                  type="number"
                  min="0"
                  step="any"
                  value={makingChargeInput}
                  onChange={(e) => setMakingChargeInput(e.target.value)}
                  placeholder="مثال: 25"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold-400 font-mono"
                />
                <span className="absolute left-3 top-2 text-xs text-slate-400 pointer-events-none">
                  ريال/جم
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                تتراوح المصنعية عادة بين 15 و 50 ريالاً للجرام حسب دقة الصياغة والعلامة التجارية.
              </p>
            </div>
          )}
        </div>

        {/* Results Column */}
        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 flex flex-col justify-between">
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-gold-500" />
              <span>تفاصيل القيمة التقديرية</span>
            </h3>

            {calculationResult ? (
              <div className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-600">قيمة الذهب الخام الصافي:</span>
                  <span className="font-bold font-mono text-navy-900">
                    {calculationResult.rawGoldValue.toFixed(2)} ر.س
                  </span>
                </div>

                {classification === 'RETAIL_JEWELLERY' && (
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-600">إجمالي المصنعية ({weight} جم × {makingCharge} ر.س):</span>
                    <span className="font-bold font-mono text-navy-900">
                      {calculationResult.makingChargeTotal.toFixed(2)} ر.س
                    </span>
                  </div>
                )}

                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-600">المجموع قبل الضريبة:</span>
                  <span className="font-bold font-mono text-navy-900">
                    {calculationResult.subtotalBeforeTax.toFixed(2)} ر.س
                  </span>
                </div>

                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <div>
                    <span className="text-slate-600 block">
                      ضريبة القيمة المضافة ZATCA ({calculationResult.taxDetails.vatRatePercent}%):
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {calculationResult.taxDetails.reasonAr}
                    </span>
                  </div>
                  <div className="text-left shrink-0">
                    <span className={`font-bold font-mono ${calculationResult.taxDetails.isZeroRated ? 'text-emerald-700' : 'text-navy-900'}`}>
                      {calculationResult.taxDetails.isZeroRated
                        ? '0.00 ر.س (نسبة الصفر 0%)'
                        : `${calculationResult.vatAmount.toFixed(2)} ر.س`}
                    </span>
                    {calculationResult.taxDetails.verificationStatus === 'PENDING_LEGAL_VERIFICATION' && (
                      <span className="block text-[10px] text-amber-700 font-medium mt-0.5">
                        (احترازي — رهن التحقق من الشهادة)
                      </span>
                    )}
                  </div>
                </div>

                {/* Grand Total */}
                <div className="mt-4 p-4 rounded-lg bg-navy-900 text-white shadow-sm">
                  <span className="text-xs text-slate-300 block mb-1">
                    إجمالي السعر التقديري المتوقع:
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl sm:text-3xl font-extrabold font-mono text-gold-400">
                      {calculationResult.grandTotal.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-300 font-semibold">ريال سعودي</span>
                  </div>
                  <span className="text-[11px] text-slate-400 block mt-1">
                    متوسط السعر الإجمالي للجرام: {calculationResult.pricePerGramTotal.toFixed(2)} ريال
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs">
                يرجى إدخال وزن ذهب صحيح لحساب القيمة التقديرية.
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200 text-[10px] text-slate-400 leading-tight">
            * هذا التقدير استرشادي مبني على سعر السوق الفوري، وتختلف الأسعار الفعلية لدى متاجر الصاغة باختلاف تكلفة القطعة وأرباح التاجر.
          </div>
        </div>
      </div>
    </div>
  );
}
