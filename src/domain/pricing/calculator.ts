/**
 * Pure Mathematical Domain Calculations for Gold Price Platform
 * Zero React dependencies. Tested independently.
 */

import { SupportedCarat, CountryConfig } from '@/config/countries.config';
import {
  RawSpotPrice,
  ExchangeRateInfo,
  PureGoldPrice,
  CaratPriceBreakdown,
  ProductClassification,
  TaxClassificationResult,
  FinalEstimatedRetailPrice,
  TraceablePriceState,
} from './types';

export const TROY_OUNCE_IN_GRAMS = 31.1034768;

/**
 * Calculates raw 24K price per gram
 */
export function calculatePureGoldPrice(
  spotUSD: number,
  exchangeRateToUSD: number,
  currencyCode: string
): PureGoldPrice {
  if (spotUSD <= 0 || isNaN(spotUSD)) {
    throw new Error('INVALID_SPOT_PRICE: Spot price must be greater than zero');
  }
  if (exchangeRateToUSD <= 0 || isNaN(exchangeRateToUSD)) {
    throw new Error('INVALID_EXCHANGE_RATE: Exchange rate must be greater than zero');
  }

  const rawPrice = (spotUSD * exchangeRateToUSD) / TROY_OUNCE_IN_GRAMS;
  return {
    rawPrice24kPerGram: rawPrice,
    displayPrice24kPerGram: Number(rawPrice.toFixed(2)),
    currencyCode,
  };
}

/**
 * Calculates a specific carat breakdown from 24K price
 */
export function calculateCaratPrice(
  pureGold: PureGoldPrice,
  carat: SupportedCarat
): CaratPriceBreakdown {
  if (carat <= 0 || carat > 24) {
    throw new Error(`INVALID_CARAT: Unsupported carat ${carat}`);
  }

  const purityFactor = carat / 24;
  const rawPrice = pureGold.rawPrice24kPerGram * purityFactor;

  return {
    carat,
    purityFactor,
    rawPricePerGram: rawPrice,
    displayPricePerGram: Number(rawPrice.toFixed(2)),
  };
}

/**
 * Evaluates VAT classification based on country rules, product classification, and purity
 */
export function evaluateVatClassification(
  country: CountryConfig,
  classification: ProductClassification,
  carat: SupportedCarat,
  isCertifiedTradable: boolean
): TaxClassificationResult {
  if (!country.vat.isVatEnabled) {
    return {
      vatRatePercent: 0,
      isZeroRated: true,
      reasonAr: 'لا تطبق ضريبة القيمة المضافة في هذه الدولة.',
    };
  }

  const purityPercent = (carat / 24) * 100;
  const isInvestment =
    classification === 'INVESTMENT_BULLION' || classification === 'INVESTMENT_COIN';

  if (
    country.vat.qualifyingInvestmentBullionZeroRated &&
    isInvestment &&
    purityPercent >= country.vat.minimumPurityForZeroRating &&
    isCertifiedTradable
  ) {
    return {
      vatRatePercent: 0,
      isZeroRated: true,
      reasonAr: 'خاضع لنسبة الصفر (0%) كمعادن استثمارية مؤهلة بنقاء 99% فأكثر وفق لوائح ZATCA.',
    };
  }

  return {
    vatRatePercent: country.vat.standardRatePercent,
    isZeroRated: false,
    reasonAr: `خاضع للضريبة بالنسبة الأساسية (${country.vat.standardRatePercent}%) على إجمالي القيمة والمصنعية.`,
  };
}

/**
 * Calculates final estimated retail price (Raw + Making + Indicative VAT)
 */
export function calculateEstimatedRetailPrice(params: {
  weightGrams: number;
  carat: SupportedCarat;
  pureGold: PureGoldPrice;
  country: CountryConfig;
  makingChargePerGram: number;
  classification: ProductClassification;
  isCertifiedTradable?: boolean;
}): FinalEstimatedRetailPrice {
  const {
    weightGrams,
    carat,
    pureGold,
    country,
    makingChargePerGram,
    classification,
    isCertifiedTradable = false,
  } = params;

  if (weightGrams <= 0) {
    throw new Error('Weight must be greater than zero');
  }

  const caratInfo = calculateCaratPrice(pureGold, carat);
  const taxDetails = evaluateVatClassification(
    country,
    classification,
    carat,
    isCertifiedTradable
  );

  const rawGoldValue = weightGrams * caratInfo.rawPricePerGram;
  const makingChargeTotal = weightGrams * makingChargePerGram;
  const subtotalBeforeTax = rawGoldValue + makingChargeTotal;
  const vatAmount = subtotalBeforeTax * (taxDetails.vatRatePercent / 100);
  const grandTotal = subtotalBeforeTax + vatAmount;

  return {
    weightGrams,
    carat,
    classification,
    rawGoldValue: Number(rawGoldValue.toFixed(2)),
    makingChargeTotal: Number(makingChargeTotal.toFixed(2)),
    subtotalBeforeTax: Number(subtotalBeforeTax.toFixed(2)),
    vatAmount: Number(vatAmount.toFixed(2)),
    grandTotal: Number(grandTotal.toFixed(2)),
    currencyCode: pureGold.currencyCode,
    pricePerGramTotal: Number((grandTotal / weightGrams).toFixed(2)),
    taxDetails,
  };
}

/**
 * Builds complete traceable price state for a country
 */
export function buildTraceablePriceState(
  spot: RawSpotPrice,
  exchangeRate: ExchangeRateInfo,
  country: CountryConfig,
  isSimulated = false
): TraceablePriceState {
  const pureGold = calculatePureGoldPrice(
    spot.priceUSD,
    exchangeRate.rateToUSD,
    country.currency.code
  );

  const carats = {} as Record<SupportedCarat, CaratPriceBreakdown>;
  for (const carat of country.supportedCarats) {
    carats[carat] = calculateCaratPrice(pureGold, carat);
  }

  return {
    spot,
    exchangeRate,
    pureGold,
    carats,
    freshness: isSimulated ? 'SIMULATED' : 'LIVE',
    isSimulated,
    environment: process.env.NODE_ENV === 'production' ? 'PRODUCTION' : 'DEVELOPMENT',
    lastSuccessfulUpdate: new Date().toISOString(),
  };
}
