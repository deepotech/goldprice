'use client';

import React, { useState, useId } from 'react';
import { SupportedCarat } from '@/config/countries.config';
import { calculatePureGoldPrice, calculateCaratPrice } from '@/domain/pricing/calculator';
import { COUNTRIES } from '@/config/countries.config';
import { Scale, ArrowDownRight, ArrowUpRight, AlertCircle, RotateCcw } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';

interface BuySellCalculatorProps {
  initialSpotPriceUSD?: number;
  initialCarat?: SupportedCarat;
}

export function BuySellCalculator({
  initialSpotPriceUSD = 2700.5,
  initialCarat = 21,
}: BuySellCalculatorProps) {
  const [carat, setCarat] = useState<SupportedCarat>(initialCarat);
  const [weightInput, setWeightInput] = useState<string>('20');
  const [buyingMakingChargeInput, setBuyingMakingChargeInput] = useState<string>('30');
  const [sellingDeductionInput, setSellingDeductionInput] = useState<string>('2'); // percentage scrap/handling discount if any

  const caratSelectId = useId();
  const weightInputId = useId();
  const buyingMakingChargeInputId = useId();
  const sellingDeductionInputId = useId();

  const weight = parseFloat(weightInput) || 0;
  const buyingMakingCharge = Math.max(0, parseFloat(buyingMakingChargeInput) || 0);
  const sellingDeductionPercent = Math.max(0, Math.min(15, parseFloat(sellingDeductionInput) || 0));

  const pureGold = calculatePureGoldPrice(
    initialSpotPriceUSD,
    COUNTRIES.SA.exchangeRate.officialPegRateToUSD || 3.75,
    'SAR'
  );

  const caratInfo = calculateCaratPrice(pureGold, carat);
  const rawGoldPricePerGram = caratInfo.displayPricePerGram;

  // 1. Raw Market Value (القيمة الخام العادلة للذهب بدون مصنعية أو هوامش)
  const rawGoldTotal = weight > 0 ? weight * rawGoldPricePerGram : 0;

  // 2. Estimated Consumer Buying Price (سعر الشراء الجديد = خام + مصنعية + ضريبة 15% على المشغولات)
  const buyingCostBeforeTax = weight > 0 ? weight * (rawGoldPricePerGram + buyingMakingCharge) : 0;
  const buyingVat = buyingCostBeforeTax * 0.15;
  const estimatedBuyingTotal = buyingCostBeforeTax + buyingVat;

  // 3. Indicative Consumer Selling Value (سعر بيع الذهب المستعمل للصاغة)
  // When consumers sell used gold (كسر الذهب):
  // - Making charges are 100% lost (محلات الذهب لا تدفع قيمة المصنعية عند الشراء من العميل).
  // - VAT is not refunded by the jeweller.
  // - The jeweller pays the raw gold weight value, sometimes minus a small melting/scrap deduction (0-3%).
  const sellingPricePerGram = rawGoldPricePerGram * (1 - sellingDeductionPercent / 100);
  const estimatedSellingTotal = weight > 0 ? weight * sellingPricePerGram : 0;

  // Value difference / loss due to retail markup
  const estimatedDifference = estimatedBuyingTotal > 0 ? estimatedBuyingTotal - estimatedSellingTotal : 0;

  const handleReset = () => {
    setCarat(21);
    setWeightInput('20');
    setBuyingMakingChargeInput('30');
    setSellingDeductionInput('2');
  };

  return (
    <div className="bg-white rounded-xl border border-surface-border p-6 md:p-8 shadow-sm space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-surface-border">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-navy-800 text-gold-400 flex items-center justify-center">
            <Scale className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-navy-900">
              حاسبة مقارنة بيع وشراء الذهب (تقدير الفارق)
            </h2>
            <p className="text-xs text-slate-500">
              مقارنة واضحة بين تكلفة شراء الذهب الجديد وسعر بيع الذهب المستعمل (الكسر)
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
        {/* Controls */}
        <div className="space-y-4">
          <div>
            <label htmlFor={caratSelectId} className="block text-xs font-bold text-navy-900 mb-1.5">
              عيار الذهب:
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

          <div>
            <label htmlFor={weightInputId} className="block text-xs font-bold text-navy-900 mb-1.5">
              وزن القطعة بالجرام:
            </label>
            <div className="relative">
              <input
                id={weightInputId}
                type="number"
                min="0.1"
                step="any"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                placeholder="20"
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold-400 font-mono"
              />
              <span className="absolute left-3 top-2.5 text-xs text-slate-400 pointer-events-none">
                جم
              </span>
            </div>
          </div>

          <div>
            <label htmlFor={buyingMakingChargeInputId} className="block text-xs font-bold text-navy-900 mb-1.5">
              مصنعية الشراء التقديرية (ريال/جرام):
            </label>
            <input
              id={buyingMakingChargeInputId}
              type="number"
              min="0"
              step="any"
              value={buyingMakingChargeInput}
              onChange={(e) => setBuyingMakingChargeInput(e.target.value)}
              placeholder="30"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold-400 font-mono"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              المصنعية المدفوعة عند شراء القطعة جديدة من الصاغة.
            </p>
          </div>

          <div>
            <label htmlFor={sellingDeductionInputId} className="block text-xs font-bold text-navy-900 mb-1.5">
              نسبة خصم التاجر التقديرية عند البيع (%):
            </label>
            <input
              id={sellingDeductionInputId}
              type="number"
              min="0"
              max="15"
              step="0.5"
              value={sellingDeductionInput}
              onChange={(e) => setSellingDeductionInput(e.target.value)}
              placeholder="2"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold-400 font-mono"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              نسبة خصم طفيفة يطبقها بعض الصاغة لتغطية تكاليف فحص وصهر الذهب المستعمل (عادة بين 0% و 3%).
            </p>
          </div>
        </div>

        {/* Comparison Outputs */}
        <div className="space-y-4">
          {/* Card 1: Estimated Buying Price */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                <ArrowUpRight className="w-4 h-4 text-rose-600" />
                <span>تكلفة الشراء التقديرية (جديد من الصاغة):</span>
              </span>
              <span className="text-[11px] text-slate-400 font-mono">شامل المصنعية والضريبة</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold font-mono text-navy-900">
                {estimatedBuyingTotal.toFixed(2)}
              </span>
              <span className="text-xs text-slate-500 font-bold">ر.س</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
              <span>سعر الجرام مع المصنعية والضريبة:</span>
              <span className="font-mono font-bold">
                {weight > 0 ? (estimatedBuyingTotal / weight).toFixed(2) : '0.00'} ر.س/جم
              </span>
            </div>
          </div>

          {/* Card 2: Estimated Selling Price */}
          <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200/80">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-emerald-900 flex items-center gap-1">
                <ArrowDownRight className="w-4 h-4 text-emerald-700" />
                <span>سعر البيع التقديري (مستعمل للصاغة):</span>
              </span>
              <span className="text-[11px] text-emerald-700 font-mono">وزن الذهب الصافي فقط</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold font-mono text-emerald-900">
                {estimatedSellingTotal.toFixed(2)}
              </span>
              <span className="text-xs text-emerald-800 font-bold">ر.س</span>
            </div>
            <div className="text-[11px] text-emerald-800 mt-1 flex justify-between">
              <span>سعر الجرام عند بيع المستعمل:</span>
              <span className="font-mono font-bold">
                {sellingPricePerGram.toFixed(2)} ر.س/جم
              </span>
            </div>
          </div>

          {/* Card 3: Difference / Spread Explanation */}
          <div className="bg-slate-100 p-4 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-2">
            <div className="flex justify-between items-center font-bold">
              <span>فارق القيمة التقريبي (تكلفة المصنعية والضريبة):</span>
              <span className="text-rose-700 font-mono text-sm">
                -{estimatedDifference.toFixed(2)} ر.س
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              عند بيع المشغولات الذهبية المستعملة لمحلات الصاغة، يُخصم كامل مبلغ المصنعية والضريبة المدفوعة عند الشراء، ولا يحاسب التاجر إلا على <strong>وزن الذهب الصافي الفعلي</strong>.
            </p>
          </div>
        </div>
      </div>

      <Alert type="info" title="تنبيه شفافية فارق البيع والشراء">
        لا تفترض المنصة أي هامش شراء أو بيع ثابت وإلزامي، لأن محلات الصاغة في المملكة تحدد هوامشها بناءً على المنافسة ونوع المشغولات ونقاء الذهب. الأرقام أعلاه استرشادية بحتة لتوضيح آلية التسعير.
      </Alert>
    </div>
  );
}
