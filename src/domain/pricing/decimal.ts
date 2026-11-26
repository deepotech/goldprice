/**
 * High-Precision Mathematical & Decimal Arithmetic Utilities
 * Enforces financial half-up rounding, intermediate 8-decimal precision,
 * and robust input validation to prevent IEEE 754 precision distortion.
 */

import { SupportedCarat } from '@/config/countries.config';

/**
 * Standard International Troy Ounce to Gram conversion factor.
 * 1 Troy Ounce = Exactly 31.1034768 grams.
 */
export const TROY_OUNCE_IN_GRAMS = 31.1034768;

/**
 * Internal calculation precision (decimal places) for intermediate values.
 */
export const INTERNAL_CALCULATION_PRECISION = 8;

/**
 * Default display precision for SAR and most regional fiat currencies.
 */
export const DEFAULT_DISPLAY_PRECISION = 2;

/**
 * Bounds for realistic market spot prices (USD per troy ounce).
 * Protects against corrupted or manipulated upstream feeds.
 */
export const MIN_PLAUSIBLE_SPOT_USD = 500.0;
export const MAX_PLAUSIBLE_SPOT_USD = 10000.0;

/**
 * Bounds for USD/SAR exchange rate.
 * Pegged around 3.75; anything outside 3.50–4.00 represents a critical configuration/feed error.
 */
export const MIN_PLAUSIBLE_USD_SAR_RATE = 3.5;
export const MAX_PLAUSIBLE_USD_SAR_RATE = 4.0;

export class PricingValidationError extends Error {
  readonly code: string;
  readonly field: string;
  readonly value: unknown;

  constructor(message: string, code: string, field: string, value: unknown) {
    super(`[${code}] ${message} (field: ${field}, value: ${String(value)})`);
    this.name = 'PricingValidationError';
    this.code = code;
    this.field = field;
    this.value = value;
  }
}

/**
 * Validates that a numeric input is a positive, non-NaN, finite number.
 */
export function validatePositiveFiniteNumber(
  value: unknown,
  fieldName: string,
  min: number = Number.EPSILON,
  max: number = Number.MAX_SAFE_INTEGER
): number {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) {
    throw new PricingValidationError(
      'Value must be a valid, finite number',
      'INVALID_NUMERIC_TYPE',
      fieldName,
      value
    );
  }

  if (value < min) {
    throw new PricingValidationError(
      `Value is below minimum allowed threshold (${min})`,
      'VALUE_BELOW_MINIMUM',
      fieldName,
      value
    );
  }

  if (value > max) {
    throw new PricingValidationError(
      `Value exceeds maximum allowed threshold (${max})`,
      'VALUE_ABOVE_MAXIMUM',
      fieldName,
      value
    );
  }

  return value;
}

/**
 * Validates spot price against sanity bounds.
 */
export function validateSpotPrice(spotPriceUSD: unknown): number {
  return validatePositiveFiniteNumber(
    spotPriceUSD,
    'spotPriceUSD',
    MIN_PLAUSIBLE_SPOT_USD,
    MAX_PLAUSIBLE_SPOT_USD
  );
}

/**
 * Validates USD/SAR exchange rate against sanity bounds.
 */
export function validateUsdSarExchangeRate(rate: unknown): number {
  return validatePositiveFiniteNumber(
    rate,
    'usdToSarRate',
    MIN_PLAUSIBLE_USD_SAR_RATE,
    MAX_PLAUSIBLE_USD_SAR_RATE
  );
}

/**
 * Validates any USD-to-target-currency FX rate as a positive finite number.
 */
export function validateFxExchangeRate(rate: unknown, currencyCode: string = 'FX'): number {
  return validatePositiveFiniteNumber(
    rate,
    `exchangeRate(${currencyCode})`,
    Number.EPSILON,
    1_000_000_000
  );
}

/**
 * Validates that a carat is one of the supported regional carats.
 */
export function validateSupportedCarat(carat: unknown): SupportedCarat {
  const validCarats: readonly SupportedCarat[] = [24, 22, 21, 18, 14];
  if (typeof carat !== 'number' || !validCarats.includes(carat as SupportedCarat)) {
    throw new PricingValidationError(
      `Unsupported carat. Must be one of [${validCarats.join(', ')}]`,
      'UNSUPPORTED_CARAT',
      'carat',
      carat
    );
  }
  return carat as SupportedCarat;
}

/**
 * Half-Up Standard Financial Rounding.
 * Rounds to specified decimal places without binary float representation bias.
 * Halfway values (e.g. 0.005) always round away from zero to 0.01.
 *
 * @param value The number to round
 * @param decimals Number of decimal places (default: 2)
 * @returns The rounded number
 */
export function roundHalfUp(value: number, decimals: number = DEFAULT_DISPLAY_PRECISION): number {
  if (!Number.isFinite(value)) {
    throw new PricingValidationError(
      'Cannot round non-finite number',
      'NON_FINITE_ROUNDING',
      'value',
      value
    );
  }

  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  return sign * Number(Math.round(Number(abs + 'e' + decimals)) + 'e-' + decimals);
}

/**
 * Formats a rounded number to a fixed decimal string representation.
 */
export function formatDecimal(value: number, decimals: number = DEFAULT_DISPLAY_PRECISION): string {
  const rounded = roundHalfUp(value, decimals);
  return rounded.toFixed(decimals);
}
