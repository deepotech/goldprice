/**
 * Mathematical Domain Calculations for Gold Price Platform
 * Preserved for backward compatibility while delegating core arithmetic to
 * decimal.ts, engine.ts, and tax/vat-calculator.ts.
 */

import { SupportedCarat, CountryConfig } from '@/config/countries.config';
import {
  TROY_OUNCE_IN_GRAMS,
  INTERNAL_CALCULATION_PRECISION,
  roundHalfUp,
  validatePositiveFiniteNumber,
} from './decimal';
import {
  RawSpotPrice,
  ExchangeRateInfo,
  PureGoldPrice,
  CaratPriceBreakdown,
  ProductClassification,
  TaxClassificationResult,
  FinalEstimatedRetailPrice,
  TraceablePriceState,
  DataFreshnessStatus,
} from './types';
import { calculateRetailOrderPrice, evaluateVatRules } from '@/domain/tax/vat-calculator';

export { TROY_OUNCE_IN_GRAMS };

/**
 * Calculates raw 24K price per gram
 */
export function calculatePureGoldPrice(
  spotUSD: number,
  exchangeRateToUSD: number,
  currencyCode: string
): PureGoldPrice {
  if (typeof spotUSD !== 'number' || spotUSD <= 0 || isNaN(spotUSD) || !Number.isFinite(spotUSD)) {
    throw new Error('INVALID_SPOT_PRICE: Spot price must be greater than zero');
  }
  if (typeof exchangeRateToUSD !== 'number' || exchangeRateToUSD <= 0 || isNaN(exchangeRateToUSD) || !Number.isFinite(exchangeRateToUSD)) {
    throw new Error('INVALID_EXCHANGE_RATE: Exchange rate must be greater than zero');
  }

  const rawPrice = roundHalfUp(
    (spotUSD * exchangeRateToUSD) / TROY_OUNCE_IN_GRAMS,
    INTERNAL_CALCULATION_PRECISION
  );

  return {
    rawPrice24kPerGram: rawPrice,
    displayPrice24kPerGram: roundHalfUp(rawPrice, 2),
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
  const rawPrice = roundHalfUp(
    pureGold.rawPrice24kPerGram * purityFactor,
    INTERNAL_CALCULATION_PRECISION
  );

  return {
    carat,
    purityFactor,
    rawPricePerGram: rawPrice,
    displayPricePerGram: roundHalfUp(rawPrice, 2),
  };
}

/**
 * Evaluates VAT classification based on country rules, product classification, and purity.
 * Delegates to the decoupled tax domain module.
 */
export function evaluateVatClassification(
  country: CountryConfig,
  classification: ProductClassification,
  carat: SupportedCarat,
  isCertifiedTradable: boolean = false
): TaxClassificationResult {
  const result = evaluateVatRules({
    countryCode: country.code,
    classification,
    carat,
    hasPurityCertificate: isCertifiedTradable,
    isTradableMarketStandard: isCertifiedTradable,
  });

  return {
    vatRatePercent: result.vatRatePercent,
    isZeroRated: result.isZeroRated,
    reasonAr: result.legalBasisAr,
    verificationStatus: result.legalStatus,
  };
}

/**
 * Calculates final estimated retail price (Raw + Making + Indicative VAT).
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

  const caratInfo = calculateCaratPrice(pureGold, carat);
  const retailResult = calculateRetailOrderPrice({
    weightGrams,
    carat,
    rawGoldPricePerGram: caratInfo.rawPricePerGram,
    makingChargePerGram,
    classification,
    countryCode: country.code,
    hasPurityCertificate: isCertifiedTradable,
    isTradableMarketStandard: isCertifiedTradable,
  });

  const taxDetails: TaxClassificationResult = {
    vatRatePercent: retailResult.vatRatePercent,
    isZeroRated: retailResult.isZeroRated,
    reasonAr: retailResult.legalBasisAr,
    verificationStatus: retailResult.legalStatus,
  };

  return {
    weightGrams,
    carat,
    classification,
    rawGoldValue: retailResult.rawGoldValue,
    makingChargeTotal: retailResult.makingChargeTotal,
    subtotalBeforeTax: retailResult.subtotalBeforeTax,
    vatAmount: retailResult.vatAmount,
    grandTotal: retailResult.grandTotal,
    currencyCode: pureGold.currencyCode,
    pricePerGramTotal: retailResult.pricePerGramTotal,
    taxDetails,
  };
}

/**
 * Builds complete traceable price state for a country.
 */
export function buildTraceablePriceState(
  spot: RawSpotPrice,
  exchangeRate: ExchangeRateInfo,
  country: CountryConfig,
  isSimulated = false,
  explicitFreshness?: DataFreshnessStatus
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

  const freshness: DataFreshnessStatus = isSimulated
    ? 'SIMULATED'
    : explicitFreshness || 'DELAYED'; // Does NOT default to LIVE without verified live feed

  return {
    spot,
    exchangeRate,
    pureGold,
    carats,
    freshness,
    isSimulated,
    environment: process.env.NODE_ENV === 'production' ? 'PRODUCTION' : 'DEVELOPMENT',
    lastSuccessfulUpdate: new Date().toISOString(),
  };
}
