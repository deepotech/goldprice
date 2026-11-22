/**
 * VAT & Tax Calculation Service (Task 9 - Tax Separation)
 * Implements Saudi ZATCA Article 36 VAT evaluation and financial rounding
 * completely decoupled from pure gold spot and carat engines.
 */

import { COUNTRIES } from '@/config/countries.config';
import { roundHalfUp, validatePositiveFiniteNumber } from '@/domain/pricing/decimal';
import {
  VatEvaluationInput,
  VatEvaluationResult,
  RetailOrderPricingInput,
  RetailOrderPricingResult,
} from './types';

/**
 * Evaluates VAT classification for a product based on statutory rules.
 */
export function evaluateVatRules(input: VatEvaluationInput): VatEvaluationResult {
  const country = COUNTRIES[input.countryCode];
  if (!country || !country.vat.isVatEnabled) {
    return {
      vatRatePercent: 0,
      isZeroRated: true,
      legalStatus: 'CONFIRMED',
      legalBasisAr: 'لا تطبق ضريبة القيمة المضافة في هذا النطاق الجغرافي.',
      notesAr: 'معفى أو غير خاضع لنظام ضريبة القيمة المضافة.',
    };
  }

  // Saudi Arabia ZATCA Rules (Article 36)
  if (input.countryCode === 'SA') {
    const purityPercent = (input.carat / 24) * 100;
    const isBullionType =
      input.classification === 'INVESTMENT_BULLION' ||
      input.classification === 'INVESTMENT_COIN';

    // Rule: Zero-rated IF AND ONLY IF:
    // 1. Is investment bullion/coin
    // 2. Purity >= 99% (>= 23.76K, practically 24K certified)
    // 3. Stamped and certified by recognized hallmark
    // 4. Tradable in global or recognized wholesale markets
    if (isBullionType && purityPercent >= country.vat.minimumPurityForZeroRating) {
      if (input.hasPurityCertificate && input.isTradableMarketStandard) {
        return {
          vatRatePercent: 0,
          isZeroRated: true,
          legalStatus: 'CONFIRMED',
          legalBasisAr: 'خاضع لنسبة الصفر (0%) بموجب المادة (36) من اللائحة التنفيذية لضريبة القيمة المضافة لهيئة الزكاة والضريبة والجمارك (ZATCA).',
          notesAr: 'سبائك استثمارية مؤهلة بنقاء 99% فأكثر ومطابقة لمواصفات التداول الدولية.',
        };
      }

      // If purity is 24K but paperwork/tradability is missing or unverified:
      return {
        vatRatePercent: country.vat.standardRatePercent,
        isZeroRated: false,
        legalStatus: 'PENDING_LEGAL_VERIFICATION',
        legalBasisAr: 'معاملة المشغولات أو السبائك غير المستوفية لشهادة النقاء المعترف بها تخضع للنسبة الأساسية 15% لحين ثبوت صفة المعدن الاستثماري المؤهل.',
        notesAr: 'يتطلب تقديم شهادة عيار معتمدة وفاتورة نظامية معتمدة للاستفادة من نسبة الصفر.',
      };
    }

    // Standard jewellery, scrap, or lower carat ornaments
    return {
      vatRatePercent: country.vat.standardRatePercent,
      isZeroRated: false,
      legalStatus: 'CONFIRMED',
      legalBasisAr: `خاضع لضريبة القيمة المضافة بالنسبة الأساسية (${country.vat.standardRatePercent}%) على إجمالي قيمة الذهب والمصنعية.`,
      notesAr: 'تطبق الضريبة على المشغولات الذهبية والحلي التجارية وفق لوائح ZATCA.',
    };
  }

  // Default fallback for other countries
  return {
    vatRatePercent: country.vat.standardRatePercent,
    isZeroRated: false,
    legalStatus: 'CONFIRMED',
    legalBasisAr: `تطبق النسبة الأساسية ${country.vat.standardRatePercent}%`,
    notesAr: country.vat.indicativeNoticeAr,
  };
}

/**
 * Calculates complete consumer order cost breakdown: Raw Gold + Making Charge + Applicable VAT.
 */
export function calculateRetailOrderPrice(input: RetailOrderPricingInput): RetailOrderPricingResult {
  const weight = validatePositiveFiniteNumber(input.weightGrams, 'weightGrams');
  const rawPricePerGram = validatePositiveFiniteNumber(input.rawGoldPricePerGram, 'rawGoldPricePerGram');
  const makingChargePerGram = Math.max(0, Number(input.makingChargePerGram) || 0);

  const vatEval = evaluateVatRules({
    countryCode: input.countryCode,
    classification: input.classification,
    carat: input.carat,
    hasPurityCertificate: input.hasPurityCertificate,
    isTradableMarketStandard: input.isTradableMarketStandard,
  });

  const rawGoldValue = roundHalfUp(weight * rawPricePerGram, 2);
  const makingChargeTotal = roundHalfUp(weight * makingChargePerGram, 2);
  const subtotalBeforeTax = roundHalfUp(rawGoldValue + makingChargeTotal, 2);
  const vatAmount = vatEval.isZeroRated
    ? 0.0
    : roundHalfUp(subtotalBeforeTax * (vatEval.vatRatePercent / 100), 2);
  const grandTotal = roundHalfUp(subtotalBeforeTax + vatAmount, 2);
  const pricePerGramTotal = roundHalfUp(grandTotal / weight, 2);

  return {
    weightGrams: weight,
    carat: input.carat,
    classification: input.classification,
    rawGoldValue,
    makingChargeTotal,
    subtotalBeforeTax,
    vatRatePercent: vatEval.vatRatePercent,
    vatAmount,
    grandTotal,
    pricePerGramTotal,
    isZeroRated: vatEval.isZeroRated,
    legalStatus: vatEval.legalStatus,
    legalBasisAr: vatEval.legalBasisAr,
  };
}
