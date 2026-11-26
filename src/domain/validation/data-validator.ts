/**
 * Data Validation Layer (Task 4)
 * Strict validation pipeline applied before any provider response reaches the pricing engine.
 *
 * Guarantees:
 * - Rejection of NaN, Infinity, negative, and out-of-bounds spot prices
 * - Timestamp sanity checks (future timestamps, stale data, clock skew)
 * - Exchange rate corridor verification
 * - Duplicate observation detection
 * - Multi-provider discrepancy measurement
 */

import {
  MIN_PLAUSIBLE_SPOT_USD,
  MAX_PLAUSIBLE_SPOT_USD,
  MIN_PLAUSIBLE_USD_SAR_RATE,
  MAX_PLAUSIBLE_USD_SAR_RATE,
  roundHalfUp,
} from '@/domain/pricing/decimal';

export type ValidationCode =
  | 'VALID'
  | 'INVALID_PRICE_NON_FINITE'
  | 'PRICE_BELOW_MINIMUM'
  | 'PRICE_ABOVE_MAXIMUM'
  | 'INVALID_CURRENCY'
  | 'INVALID_TIMESTAMP'
  | 'FUTURE_TIMESTAMP'
  | 'STALE_DATA'
  | 'DUPLICATE_OBSERVATION'
  | 'INVALID_EXCHANGE_RATE';

export interface CandidateTick {
  spotPriceUSD: unknown;
  currency: unknown;
  sourceTimestamp: unknown;
  retrievalTimestamp: unknown;
  usdToSarRate: unknown;
  providerName: string;
}

export interface LastKnownValidTick {
  spotPriceUSD: number;
  sourceTimestamp: string;
  retrievalTimestamp: string;
  providerName: string;
}

export interface ValidationResult {
  isValid: boolean;
  code: ValidationCode;
  errorMessage?: string;
  validatedSpotUSD?: number;
  validatedExchangeRate?: number;
  sourceTimestampISO?: string;
  retrievalTimestampISO?: string;
  ageSeconds?: number;
  isDuplicate?: boolean;
}

export interface ProviderDiscrepancyResult {
  primaryProvider: string;
  primaryPriceUSD: number;
  secondaryProvider: string;
  secondaryPriceUSD: number;
  discrepancyUSD: number;
  discrepancyPercent: number;
  classification: 'CONCORDANT' | 'MINOR_VARIANCE' | 'ELEVATED_SPREAD' | 'MATERIAL_DISAGREEMENT';
  isAcceptable: boolean;
}

/**
 * Validates a candidate tick from a provider before calculating prices.
 */
export function validateCandidateTick(
  candidate: CandidateTick,
  lastKnown?: LastKnownValidTick,
  options?: { maxAgeSeconds?: number; maxFutureSkewSeconds?: number; targetCurrency?: string }
): ValidationResult {
  const maxAge = options?.maxAgeSeconds ?? 1800; // 30 minutes
  const maxFutureSkew = options?.maxFutureSkewSeconds ?? 60; // 60s tolerance for server clock drift

  // 1. Validate Spot Price
  const spot = candidate.spotPriceUSD;
  if (typeof spot !== 'number' || Number.isNaN(spot) || !Number.isFinite(spot)) {
    return {
      isValid: false,
      code: 'INVALID_PRICE_NON_FINITE',
      errorMessage: `Spot price is not a finite number: ${String(spot)}`,
    };
  }

  if (spot < MIN_PLAUSIBLE_SPOT_USD) {
    return {
      isValid: false,
      code: 'PRICE_BELOW_MINIMUM',
      errorMessage: `Spot price ${spot} is below minimum sanity threshold of $${MIN_PLAUSIBLE_SPOT_USD}`,
    };
  }

  if (spot > MAX_PLAUSIBLE_SPOT_USD) {
    return {
      isValid: false,
      code: 'PRICE_ABOVE_MAXIMUM',
      errorMessage: `Spot price ${spot} exceeds maximum sanity threshold of $${MAX_PLAUSIBLE_SPOT_USD}`,
    };
  }

  // 2. Validate Currency
  if (candidate.currency !== 'USD') {
    return {
      isValid: false,
      code: 'INVALID_CURRENCY',
      errorMessage: `Unsupported currency '${String(candidate.currency)}'. Expected 'USD'`,
    };
  }

  // 3. Validate Exchange Rate
  const rate = candidate.usdToSarRate;
  const targetCurrency = (options?.targetCurrency ?? 'SAR').trim().toUpperCase();
  const isDefaultSarCheck = targetCurrency === 'SAR' && !options?.targetCurrency;
  if (
    typeof rate !== 'number' ||
    Number.isNaN(rate) ||
    !Number.isFinite(rate) ||
    rate <= 0 ||
    (isDefaultSarCheck && (rate < MIN_PLAUSIBLE_USD_SAR_RATE || rate > MAX_PLAUSIBLE_USD_SAR_RATE))
  ) {
    return {
      isValid: false,
      code: 'INVALID_EXCHANGE_RATE',
      errorMessage: isDefaultSarCheck
        ? `Exchange rate ${String(rate)} is outside valid corridor [${MIN_PLAUSIBLE_USD_SAR_RATE}, ${MAX_PLAUSIBLE_USD_SAR_RATE}]`
        : `Exchange rate ${String(rate)} must be a positive finite number for ${targetCurrency}`,
    };
  }

  // 4. Validate Timestamps
  const srcDate = new Date(candidate.sourceTimestamp as string);
  if (Number.isNaN(srcDate.getTime())) {
    return {
      isValid: false,
      code: 'INVALID_TIMESTAMP',
      errorMessage: `Source timestamp '${String(candidate.sourceTimestamp)}' cannot be parsed`,
    };
  }

  const nowMs = Date.now();
  const srcMs = srcDate.getTime();
  const ageSeconds = Math.max(0, Math.floor((nowMs - srcMs) / 1000));

  // Check clock skew (future timestamp)
  if (srcMs - nowMs > maxFutureSkew * 1000) {
    return {
      isValid: false,
      code: 'FUTURE_TIMESTAMP',
      errorMessage: `Source timestamp is in the future (${Math.round((srcMs - nowMs) / 1000)}s ahead of server clock)`,
    };
  }

  // Check staleness threshold
  if (ageSeconds > maxAge) {
    return {
      isValid: false,
      code: 'STALE_DATA',
      ageSeconds,
      errorMessage: `Source data is stale (${ageSeconds}s old, exceeds threshold of ${maxAge}s)`,
    };
  }

  // 5. Duplicate Detection
  let isDuplicate = false;
  if (lastKnown) {
    const isSamePrice = Math.abs(spot - lastKnown.spotPriceUSD) < 0.0001;
    const isSameTimestamp = srcDate.toISOString() === new Date(lastKnown.sourceTimestamp).toISOString();
    if (isSamePrice && isSameTimestamp) {
      isDuplicate = true;
    }
  }

  const retDate = candidate.retrievalTimestamp
    ? new Date(candidate.retrievalTimestamp as string)
    : new Date();
  const retrievalTimestampISO = Number.isNaN(retDate.getTime())
    ? new Date().toISOString()
    : retDate.toISOString();

  return {
    isValid: true,
    code: isDuplicate ? 'DUPLICATE_OBSERVATION' : 'VALID',
    validatedSpotUSD: spot,
    validatedExchangeRate: rate,
    sourceTimestampISO: srcDate.toISOString(),
    retrievalTimestampISO,
    ageSeconds,
    isDuplicate,
  };
}

/**
 * Measures disagreement between two independent providers.
 * Enforces Rule: Do not blindly accept one provider's value when another provider disagrees materially.
 */
export function measureProviderDiscrepancy(
  primaryProvider: string,
  primaryPriceUSD: number,
  secondaryProvider: string,
  secondaryPriceUSD: number
): ProviderDiscrepancyResult {
  const discrepancyUSD = roundHalfUp(Math.abs(primaryPriceUSD - secondaryPriceUSD), 2);
  const discrepancyPercent = roundHalfUp((discrepancyUSD / primaryPriceUSD) * 100, 3);

  let classification: ProviderDiscrepancyResult['classification'];
  let isAcceptable: boolean;

  if (discrepancyPercent < 0.5) {
    classification = 'CONCORDANT';
    isAcceptable = true;
  } else if (discrepancyPercent <= 1.5) {
    classification = 'MINOR_VARIANCE';
    isAcceptable = true;
  } else if (discrepancyPercent <= 3.5) {
    classification = 'ELEVATED_SPREAD';
    isAcceptable = true;
  } else {
    classification = 'MATERIAL_DISAGREEMENT';
    isAcceptable = false; // Requires verification
  }

  return {
    primaryProvider,
    primaryPriceUSD,
    secondaryProvider,
    secondaryPriceUSD,
    discrepancyUSD,
    discrepancyPercent,
    classification,
    isAcceptable,
  };
}
