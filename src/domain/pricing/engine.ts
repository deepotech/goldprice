/**
 * Gold Pricing Engine (Task 2 Core Engine)
 * Pure, standalone domain calculation engine with zero UI or framework dependencies.
 *
 * ARITHMETIC STRATEGY:
 * - Constant: 1 Troy Ounce = 31.1034768 grams.
 * - Pure Gold (24K) Formula: Price24K = (SpotPriceUSD * USDToSAR) / 31.1034768
 * - Other Carats Formula: PriceCarat = Price24K * (Carat / 24)
 * - Internal Precision: Intermediate calculations retain 8 decimal places (INTERNAL_CALCULATION_PRECISION).
 * - Display Precision: Consumer fiat prices rounded to 2 decimal places (DEFAULT_DISPLAY_PRECISION).
 * - Rounding Mode: Half-Up Commercial Rounding (round away from zero at 0.5 without IEEE 754 bias).
 * - Invalid Input Behavior: Throws typed PricingValidationError with field name, invalid value, and error code.
 */

import { SupportedCarat } from '@/config/countries.config';
import {
  TROY_OUNCE_IN_GRAMS,
  INTERNAL_CALCULATION_PRECISION,
  DEFAULT_DISPLAY_PRECISION,
  roundHalfUp,
  formatDecimal,
  validateSpotPrice,
  validateUsdSarExchangeRate,
  validateFxExchangeRate,
  PricingValidationError,
} from './decimal';
import {
  PricingEngineInput,
  PricingEngineOutput,
  CaratCalculationOutput,
} from './types';

export const SUPPORTED_CARATS: readonly SupportedCarat[] = [24, 22, 21, 18, 14] as const;

/**
 * Calculates a single carat price given raw 24K price per gram.
 */
export function calculateCaratFrom24K(
  raw24kPerGram: number,
  carat: SupportedCarat,
  displayDecimals: number = DEFAULT_DISPLAY_PRECISION
): CaratCalculationOutput {
  const purityFactor = carat / 24;
  const rawPricePerGram = roundHalfUp(
    raw24kPerGram * purityFactor,
    INTERNAL_CALCULATION_PRECISION
  );
  const displayPricePerGram = roundHalfUp(rawPricePerGram, displayDecimals);
  const displayPriceFormatted = formatDecimal(displayPricePerGram, displayDecimals);

  return {
    carat,
    purityFactor,
    rawPricePerGram,
    displayPricePerGram,
    displayPriceFormatted,
  };
}

/**
 * Core Standalone Gold Pricing Engine (Multi-Currency)
 * Validates all inputs and produces institutional-grade, traceable price outputs.
 */
export function calculateGoldPrices(input: PricingEngineInput): PricingEngineOutput {
  const targetCurrency = (input.targetCurrency ?? 'SAR').trim().toUpperCase();
  const displayDecimals = input.displayDecimals ?? DEFAULT_DISPLAY_PRECISION;

  // 1. Strict Input Validation
  const validatedSpotUSD = validateSpotPrice(input.spotPriceUSD);
  const validatedExchangeRate =
    targetCurrency === 'SAR' && !input.fxMetadata
      ? validateUsdSarExchangeRate(input.usdToSarRate)
      : validateFxExchangeRate(input.usdToSarRate, targetCurrency);

  if (input.spotPriceCurrency !== 'USD') {
    throw new PricingValidationError(
      `Unsupported spot currency: ${input.spotPriceCurrency}. Expected 'USD'`,
      'UNSUPPORTED_SPOT_CURRENCY',
      'spotPriceCurrency',
      input.spotPriceCurrency
    );
  }

  if (!input.sourceProvider || input.sourceProvider.trim().length === 0) {
    throw new PricingValidationError(
      'Source provider identifier cannot be empty',
      'MISSING_PROVIDER',
      'sourceProvider',
      input.sourceProvider
    );
  }

  if (!input.sourceTimestamp || Number.isNaN(Date.parse(input.sourceTimestamp))) {
    throw new PricingValidationError(
      'Source timestamp must be a valid ISO 8601 string',
      'INVALID_SOURCE_TIMESTAMP',
      'sourceTimestamp',
      input.sourceTimestamp
    );
  }

  if (!input.retrievalTimestamp || Number.isNaN(Date.parse(input.retrievalTimestamp))) {
    throw new PricingValidationError(
      'Retrieval timestamp must be a valid ISO 8601 string',
      'INVALID_RETRIEVAL_TIMESTAMP',
      'retrievalTimestamp',
      input.retrievalTimestamp
    );
  }

  // 2. High-precision Pure Gold (24K) per gram calculation
  // Formula: Price24K = (SpotPriceUSD * USDToTargetCurrency) / 31.1034768
  const rawOunceLocal = validatedSpotUSD * validatedExchangeRate;
  const raw24kPerGram = roundHalfUp(
    rawOunceLocal / TROY_OUNCE_IN_GRAMS,
    INTERNAL_CALCULATION_PRECISION
  );

  // 3. Calculate all supported carats: 24, 22, 21, 18, 14
  const c24 = calculateCaratFrom24K(raw24kPerGram, 24, displayDecimals);
  const c22 = calculateCaratFrom24K(raw24kPerGram, 22, displayDecimals);
  const c21 = calculateCaratFrom24K(raw24kPerGram, 21, displayDecimals);
  const c18 = calculateCaratFrom24K(raw24kPerGram, 18, displayDecimals);
  const c14 = calculateCaratFrom24K(raw24kPerGram, 14, displayDecimals);

  // 4. Troy ounce in target local currency
  const displayOunceLocal = roundHalfUp(rawOunceLocal, displayDecimals);
  const ounceLocalBlock = {
    raw: roundHalfUp(rawOunceLocal, INTERNAL_CALCULATION_PRECISION),
    display: displayOunceLocal,
    displayFormatted: formatDecimal(displayOunceLocal, displayDecimals),
  };

  return {
    currency: targetCurrency,
    pricePerTroyOunceUSD: validatedSpotUSD,
    pricePerTroyOunceLocal: ounceLocalBlock,
    pricePerTroyOunceSAR: ounceLocalBlock,
    carats: {
      24: c24,
      22: c22,
      21: c21,
      18: c18,
      14: c14,
    },
    calculationTimestamp: new Date().toISOString(),
    dataFreshnessStatus: input.dataStatus,
    sourceMetadata: {
      sourceProvider: input.sourceProvider,
      sourceTimestamp: input.sourceTimestamp,
      retrievalTimestamp: input.retrievalTimestamp,
      isSimulated: input.isSimulated,
      usdToSarRate: validatedExchangeRate,
      exchangeRate: validatedExchangeRate,
      ...(input.fxMetadata ? { fxMetadata: input.fxMetadata } : {}),
    },
  };
}

/**
 * Core Standalone Saudi Gold Pricing Engine (Backward-compatible SAR wrapper)
 */
export function calculateSaudiGoldPrices(input: PricingEngineInput): PricingEngineOutput {
  return calculateGoldPrices({
    ...input,
    targetCurrency: input.targetCurrency ?? 'SAR',
  });
}
