/**
 * Arab-Market Currency Catalog & Coverage Evaluator (Phase 5.3.3)
 * Distinguishes currency support (from FX provider) from country support (countries.config.ts).
 */

import { NormalizedFxRates } from '@/providers/fx-types';

export interface ArabCurrencySpec {
  code: string;
  nameEn: string;
  nameAr: string;
  displayDecimals: number;
  isPeggedToUSD: boolean;
}

export const ARAB_MARKET_CURRENCIES: readonly ArabCurrencySpec[] = [
  { code: 'SAR', nameEn: 'Saudi Riyal', nameAr: 'الريال السعودي', displayDecimals: 2, isPeggedToUSD: true },
  { code: 'AED', nameEn: 'UAE Dirham', nameAr: 'الدرهم الإماراتي', displayDecimals: 2, isPeggedToUSD: true },
  { code: 'QAR', nameEn: 'Qatari Riyal', nameAr: 'الريال القطري', displayDecimals: 2, isPeggedToUSD: true },
  { code: 'KWD', nameEn: 'Kuwaiti Dinar', nameAr: 'الدينار الكويتي', displayDecimals: 3, isPeggedToUSD: false },
  { code: 'BHD', nameEn: 'Bahraini Dinar', nameAr: 'الدينار البحريني', displayDecimals: 3, isPeggedToUSD: true },
  { code: 'OMR', nameEn: 'Omani Rial', nameAr: 'الريال العماني', displayDecimals: 3, isPeggedToUSD: true },
  { code: 'JOD', nameEn: 'Jordanian Dinar', nameAr: 'الدينار الأردني', displayDecimals: 3, isPeggedToUSD: true },
  { code: 'IQD', nameEn: 'Iraqi Dinar', nameAr: 'الدينار العراقي', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'EGP', nameEn: 'Egyptian Pound', nameAr: 'الجنيه المصري', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'MAD', nameEn: 'Moroccan Dirham', nameAr: 'الدرهم المغربي', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'TND', nameEn: 'Tunisian Dinar', nameAr: 'الدينار التونسي', displayDecimals: 3, isPeggedToUSD: false },
  { code: 'DZD', nameEn: 'Algerian Dinar', nameAr: 'الدينار الجزائري', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'LYD', nameEn: 'Libyan Dinar', nameAr: 'الدينار الليبي', displayDecimals: 3, isPeggedToUSD: false },
  { code: 'SDG', nameEn: 'Sudanese Pound', nameAr: 'الجنيه السوداني', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'LBP', nameEn: 'Lebanese Pound', nameAr: 'الليرة اللبنانية', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'SYP', nameEn: 'Syrian Pound', nameAr: 'الليرة السورية', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'YER', nameEn: 'Yemeni Rial', nameAr: 'الريال اليمني', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'MRU', nameEn: 'Mauritanian Ouguiya', nameAr: 'الأوقية الموريتانية', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'SOS', nameEn: 'Somali Shilling', nameAr: 'الشلن الصومالي', displayDecimals: 2, isPeggedToUSD: false },
  { code: 'DJF', nameEn: 'Djiboutian Franc', nameAr: 'الفرنك الجيبوتي', displayDecimals: 2, isPeggedToUSD: true },
  { code: 'KMF', nameEn: 'Comorian Franc', nameAr: 'الفرنك القمري', displayDecimals: 2, isPeggedToUSD: false },
] as const;

export interface CurrencyCoverageEntry {
  code: string;
  nameEn: string;
  nameAr: string;
  providerAvailable: boolean;
  rate: number | null;
  rateValid: boolean;
  sourceTimestamp: string;
  nextUpdateTimestamp?: string;
  usableForConversion: boolean;
}

export function getArabCurrencySpec(code: string): ArabCurrencySpec | undefined {
  const upper = code.trim().toUpperCase();
  return ARAB_MARKET_CURRENCIES.find((c) => c.code === upper);
}

/**
 * Evaluates actual provider coverage for all 21 Arab-market currencies.
 * Never claims a currency is supported unless the provider actually returned a valid positive finite rate.
 */
export function evaluateArabCurrencyCoverage(fxRates: NormalizedFxRates): CurrencyCoverageEntry[] {
  return ARAB_MARKET_CURRENCIES.map((spec) => {
    const rawRate = fxRates.rates[spec.code];
    const isValid = typeof rawRate === 'number' && Number.isFinite(rawRate) && rawRate > 0;
    return {
      code: spec.code,
      nameEn: spec.nameEn,
      nameAr: spec.nameAr,
      providerAvailable: Object.prototype.hasOwnProperty.call(fxRates.rates, spec.code),
      rate: isValid ? rawRate : null,
      rateValid: isValid,
      sourceTimestamp: fxRates.sourceTimestamp,
      nextUpdateTimestamp: fxRates.nextUpdateTimestamp,
      usableForConversion: isValid,
    };
  });
}
