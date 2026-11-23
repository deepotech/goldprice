'use client';

import React, { useState, useId } from 'react';
import { SupportedCarat } from '@/config/countries.config';
import { calculateGoldZakat, DEFAULT_GOLD_NISAB_GRAMS_24K, ZAKAT_RATE_PERCENT } from '@/domain/zakat/zakat-calculator';
import { GoldHoldingPurpose } from '@/domain/zakat/types';
import { Coins, CheckCircle2, XCircle, AlertTriangle, RotateCcw, Info, Settings2 } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';

interface ZakatCalculatorProps {
  initialPrice24k?: number;
}

export function ZakatCalculator({ initialPrice24k = 325.53 }: ZakatCalculatorProps) {
  const [carat, setCarat] = useState<SupportedCarat>(21);
  const [weightInput, setWeightInput] = useState<string>('100');
  const [holdingPurpose, setHoldingPurpose] = useState<GoldHoldingPurpose>('SAVINGS_INVESTMENT');
  const [hawlSatisfied, setHawlSatisfied] = useState<boolean>(true);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [customNisabInput, setCustomNisabInput] = useState<string>('85');

  const caratSelectId = useId();
  const weightInputId = useId();
  const purposeSelectId = useId();
  const customNisabInputId = useId();

  const weight = parseFloat(weightInput);
  const customNisab = parseFloat(customNisabInput) || DEFAULT_GOLD_NISAB_GRAMS_24K;

  let zakatResult: ReturnType<typeof calculateGoldZakat> | null = null;
  let inputError: string | null = null;

  if (isNaN(weight) || weight <= 0) {
    inputError = 'يرجى إدخال وزن ذهب صحيح أكبر من الصفر.';
  } else {
    try {
      zakatResult = calculateGoldZakat({
        weightGrams: weight,
        carat,
        price24kPerGram: initialPrice24k,
        currencyCode: 'SAR',
        holdingPurpose,
        hawlSatisfied,
        customNisabGrams24k: customNisab,
      });
    } catch (err: unknown) {
      inputError = 'حدث خطأ أثناء احتساب الزكاة.';
    }
  }

  const handleReset = () => {
    setCarat(21);
    setWeightInput('100');
    setHoldingPurpose('SAVINGS_INVESTMENT');
    setHawlSatisfied(true);
    setCustomNisabInput('85');
    setShowAdvanced(false);
  };

  return (
    <div className="bg-white rounded-xl border border-surface-border p-6 md:p-8 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-surface-border">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
            <Coins className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-navy-900">
              حاسبة زكاة الذهب الشرعية
            </h2>
            <p className="text-xs text-slate-500">
              احتساب النصاب (85 جم ذهب خالص عيار 24) ومقدار ربع العُشر (2.5%)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="text-xs text-slate-500 hover:text-navy-900 flex items-center gap-1 transition-colors px-2 py-1 rounded hover:bg-slate-100"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>إعادة ضبط</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Input Controls */}
        <div className="space-y-4">
          {/* Carat Selector */}
          <div>
            <label htmlFor={caratSelectId} className="block text-xs font-bold text-navy-900 mb-1.5">
              عيار الذهب المملوك:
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
            <p className="text-[11px] text-slate-400 mt-1">
              يتم تحويل الذهب لعيار 24 تلقائياً لمعرفة بلوغ النصاب الشرعي (معامل عيار {carat} هو {carat}/24).
            </p>
          </div>

          {/* Weight Input */}
          <div>
            <label htmlFor={weightInputId} className="block text-xs font-bold text-navy-900 mb-1.5">
              الوزن الإجمالي بالجرام:
            </label>
            <div className="relative">
              <input
                id={weightInputId}
                type="number"
                min="0.1"
                step="any"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                placeholder="مثال: 100"
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold-400 font-mono"
              />
              <span className="absolute left-3 top-2.5 text-xs text-slate-400 pointer-events-none">
                جم
              </span>
            </div>
            {inputError && (
              <p className="text-xs text-rose-600 mt-1">{inputError}</p>
            )}
          </div>

          {/* Holding Purpose */}
          <div>
            <label htmlFor={purposeSelectId} className="block text-xs font-bold text-navy-900 mb-1.5">
              الغرض من اقتناء الذهب:
            </label>
            <select
              id={purposeSelectId}
              value={holdingPurpose}
              onChange={(e) => setHoldingPurpose(e.target.value as GoldHoldingPurpose)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold-400"
            >
              <option value="SAVINGS_INVESTMENT">سبائك أو جنيهات أو مدخرات نقدية (تجب فيها الزكاة باتفاق)</option>
              <option value="TRADE_INVENTORY">عروض تجارة لتجار الصاغة والمحلات (تجب فيها الزكاة باتفاق)</option>
              <option value="PERSONAL_CUSTOMARY_JEWELLERY">حلي ومجوهرات للاستعمال الشخصي المعتاد (محل خلاف فقهي معتبر)</option>
            </select>
          </div>

          {/* Hawl Checkbox */}
          <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 flex items-start gap-3">
            <input
              type="checkbox"
              id="hawl-checkbox"
              checked={hawlSatisfied}
              onChange={(e) => setHawlSatisfied(e.target.checked)}
              className="mt-0.5 w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
            />
            <label htmlFor="hawl-checkbox" className="text-xs text-slate-700 leading-relaxed cursor-pointer">
              <strong>مرور الحول الهجري:</strong> حال على هذا الذهب سنة قمرية هجرية كاملة (354 يوماً تقريباً) وهو في ملكي ويزيد عن النصاب طوال الحول.
            </label>
          </div>

          {/* Advanced Nisab Settings Toggle */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-xs text-slate-500 hover:text-navy-900 flex items-center gap-1 font-medium transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{showAdvanced ? 'إخفاء إعداد النصاب المتقدم' : 'تعديل مرجع النصاب (متقدم)'}</span>
            </button>

            {showAdvanced && (
              <div className="mt-2 p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                <label htmlFor={customNisabInputId} className="block text-[11px] font-bold text-navy-900">
                  نصاب الذهب الخالص بالجرام (الافتراضي 85 جم):
                </label>
                <input
                  id={customNisabInputId}
                  type="number"
                  min="1"
                  step="any"
                  value={customNisabInput}
                  onChange={(e) => setCustomNisabInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 font-mono"
                />
                <p className="text-[10px] text-slate-400">
                  النصاب الشرعي المنصوص عليه يعادل عشرين ديناراً ذهبياً، ويقدّره جمهور الفقهاء المعاصرين بـ 85 جراماً من عيار 24.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Results & Summary */}
        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 flex flex-col justify-between space-y-4">
          <div className="space-y-3.5">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-gold-500" />
              <span>نتيجة فحص النصاب والزكاة</span>
            </h3>

            {zakatResult ? (
              <div className="space-y-3 text-xs sm:text-sm">
                {/* Pure Gold Conversion Card */}
                <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-1">
                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span>الوزن الإجمالي المدخل:</span>
                    <span className="font-mono font-bold text-navy-900">{weight} جم (عيار {carat})</span>
                  </div>
                  <div className="flex justify-between items-center text-xs text-slate-600 pt-1 border-t border-slate-100">
                    <span>الوزن المعادل ذهباً خالصاً (عيار 24):</span>
                    <span className="font-mono font-bold text-gold-600 text-sm">
                      {zakatResult.pureGoldEquivalentGrams} جم
                    </span>
                  </div>
                </div>

                {/* Nisab Evaluation Status */}
                <div className={`p-3 rounded-lg border flex items-center gap-2.5 ${
                  zakatResult.isNisabReached
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}>
                  {zakatResult.isNisabReached ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-amber-600 shrink-0" />
                  )}
                  <div className="text-xs">
                    <p className="font-bold">
                      {zakatResult.isNisabReached ? 'الذهب بلغ النصاب الشرعي' : 'الذهب دون النصاب الشرعي'}
                    </p>
                    <p className="text-[11px] opacity-80">
                      نصاب الذهب: {zakatResult.nisabGramsReference} جم عيار 24 (يقدر بـ {zakatResult.nisabValueLocalCurrency.toFixed(2)} ر.س بسعر اليوم)
                    </p>
                  </div>
                </div>

                {/* Zakat Due Amount Card */}
                <div className={`p-4 rounded-xl text-white shadow-sm ${
                  zakatResult.isZakatDue ? 'bg-navy-900' : 'bg-slate-700'
                }`}>
                  <span className="text-xs text-slate-300 block mb-1 font-medium">
                    مقدار الزكاة الواجب إخراجها شرعاً ({zakatResult.zakatRatePercent}%):
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl sm:text-3xl font-extrabold font-mono text-gold-400">
                      {zakatResult.zakatDueValue.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-300 font-semibold">ريال سعودي</span>
                  </div>
                  <div className="text-xs text-slate-300 mt-2 pt-2 border-t border-slate-600 flex justify-between">
                    <span>أو إخراج وزناً من الذهب الخالص:</span>
                    <span className="font-mono font-bold text-gold-300">
                      {zakatResult.zakatDueGrams24k} جم عيار 24
                    </span>
                  </div>
                </div>

                {/* Jurisprudence Notes */}
                <div className="p-3 bg-white rounded-lg border border-slate-200 text-xs text-slate-600 leading-relaxed">
                  <p>{zakatResult.notesAr}</p>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs">
                يرجى إدخال وزن صحيح لمعاينة تفاصيل الزكاة.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mandatory Religious Disclaimer */}
      <Alert type="warning" title="إخلاء مسؤولية شرعية هام">
        {zakatResult?.scholarlyDisclaimerAr || 'هذه الحاسبة أداة رياضية استرشادية، ويُرجى الرجوع للجهات الإفتائية المعتمدة للتحقق من الأحكام الشرعية الخاصة بكل حالة.'}
      </Alert>
    </div>
  );
}
