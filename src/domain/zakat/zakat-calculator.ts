/**
 * Islamic Gold Zakat Calculation Domain Service (Phase 4E)
 * Uses high-precision arithmetic (decimal.ts) and avoids floating-point errors.
 */

import { roundHalfUp, validatePositiveFiniteNumber } from '@/domain/pricing/decimal';
import { ZakatCalculationInput, ZakatCalculationResult, GoldHoldingPurpose } from './types';

export const DEFAULT_GOLD_NISAB_GRAMS_24K = 85.0; // 85 grams pure 24K gold
export const ZAKAT_RATE_PERCENT = 2.5; // 2.5% (رُبع العُشر)

export const SCHOLARLY_DISCLAIMER_AR =
  'هذه الحاسبة أداة حسابية استرشادية مبنية على المنهج الفقهي الشائع (نصاب 85 جراماً من الذهب الخالص عيار 24 ونسبة 2.5% بعد تمام الحول الهجري). لا تعتبر هذه النتائج فتوى شرعية ملزمة؛ يُرجى الرجوع للجهات الإفتائية المعتمدة (مثل هيئة كبار العلماء أو دور الإفتاء الرسمية) للتحقق من الأحكام الخاصة بالحلي المستعمل والتفاصيل الدقيقة.';

/**
 * Calculates gold Zakat according to Islamic jurisprudence principles.
 */
export function calculateGoldZakat(input: ZakatCalculationInput): ZakatCalculationResult {
  const weightGrams = validatePositiveFiniteNumber(input.weightGrams, 'weightGrams');
  const price24kPerGram = validatePositiveFiniteNumber(input.price24kPerGram, 'price24kPerGram');

  const supportedCarats = [24, 22, 21, 18, 14];
  if (!supportedCarats.includes(input.carat)) {
    throw new Error(`INVALID_CARAT: Unsupported carat ${input.carat}. Must be one of: 24, 22, 21, 18, 14`);
  }

  const holdingPurpose: GoldHoldingPurpose = input.holdingPurpose ?? 'SAVINGS_INVESTMENT';
  // Hawl condition: Must be explicitly verified as true. If undefined or false, Zakat cannot be declared due.
  const isHawlExplicitlyTrue = input.hawlSatisfied === true;
  const isHawlUnknown = input.hawlSatisfied === undefined || input.hawlSatisfied === null;
  const hawlSatisfied = isHawlExplicitlyTrue;

  const nisabGramsReference = input.customNisabGrams24k && input.customNisabGrams24k > 0
    ? input.customNisabGrams24k
    : DEFAULT_GOLD_NISAB_GRAMS_24K;
  const currencyCode = input.currencyCode || 'SAR';

  // 1. Calculate Purity Factor and Pure 24K Equivalent
  const purityFactor = input.carat / 24;
  const pureGoldEquivalentGrams = roundHalfUp(weightGrams * purityFactor, 4);

  // 2. Evaluate Nisab Threshold
  const isNisabReached = pureGoldEquivalentGrams >= nisabGramsReference;
  const nisabValueLocalCurrency = roundHalfUp(nisabGramsReference * price24kPerGram, 2);

  // 3. Determine if Zakat is technically due based on inputs
  // Requires both Nisab reached AND Hawl explicitly verified.
  // Never silently assume Hawl when unknown.
  const isZakatDue = isNisabReached && isHawlExplicitlyTrue;

  let zakatDueGrams24k = 0;
  let zakatDueValue = 0;

  if (isZakatDue) {
    zakatDueGrams24k = roundHalfUp(pureGoldEquivalentGrams * (ZAKAT_RATE_PERCENT / 100), 4);
    zakatDueValue = roundHalfUp(zakatDueGrams24k * price24kPerGram, 2);
  }

  // 4. Formulate contextual Arabic notes
  let notesAr = '';
  if (!isNisabReached) {
    const diff = roundHalfUp(nisabGramsReference - pureGoldEquivalentGrams, 2);
    notesAr = `الوزن الصافي الخالص (${pureGoldEquivalentGrams} جم) لم يبلغ النصاب الشرعي (${nisabGramsReference} جم عيار 24). ينقص عن النصاب ${diff} جراماً، فلا تجب فيه الزكاة.`;
  } else if (isHawlUnknown) {
    notesAr = `الذهب بلغ النصاب الشرعي (${pureGoldEquivalentGrams} جم)، ولكن لم يتم تحديد أو تأكيد اكتمال الحول الهجري (سنة قمرية كاملة). لا تجب الزكاة شرعاً إلا بعد تمام الحول في ملك المزكي.`;
  } else if (!isHawlExplicitlyTrue) {
    notesAr = `الذهب بلغ النصاب الشرعي (${pureGoldEquivalentGrams} جم)، ولكن لم يكتمل عليه الحول الهجري (سنة قمرية كاملة في ملكك). تجب الزكاة عند تمام الحول.`;
  } else if (holdingPurpose === 'PERSONAL_CUSTOMARY_JEWELLERY') {
    notesAr = `بلغ النصاب وحال عليه الحول. تنبيه فقهي: الحلي المعد للاستعمال الشخصي المعتاد محل خلاف فقهي معتبر؛ فجمهور الفقهاء (المالكية والشافعية والحنابلة) يرون عدم وجوب الزكاة فيه، بينما يوجبها الحنفية وبعض المحققين بمقدار ربع العشر (2.5%) المبين أعلاه.`;
  } else {
    notesAr = `بلغ الذهب النصاب الشرعي (${pureGoldEquivalentGrams} جم >= ${nisabGramsReference} جم) وحال عليه الحول لغرض الادخار/الاستثمار، فتجب فيه الزكاة بمقدار ربع العشر (2.5%) شرعاً.`;
  }

  return {
    weightGrams,
    carat: input.carat,
    holdingPurpose,
    purityFactor,
    pureGoldEquivalentGrams,
    nisabGramsReference,
    nisabValueLocalCurrency,
    isNisabReached,
    hawlSatisfied,
    isZakatDue,
    zakatRatePercent: ZAKAT_RATE_PERCENT,
    zakatDueGrams24k,
    zakatDueValue,
    currencyCode,
    notesAr,
    scholarlyDisclaimerAr: SCHOLARLY_DISCLAIMER_AR,
  };
}
