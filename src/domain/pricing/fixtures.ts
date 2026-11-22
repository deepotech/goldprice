/**
 * Explicitly Labeled Simulated Data Fixtures for Local Development & Testing Only.
 * NEVER USE IN PRODUCTION.
 */

import { RawSpotPrice, ExchangeRateInfo, TraceablePriceState } from './types';
import { COUNTRIES } from '@/config/countries.config';
import { buildTraceablePriceState } from './calculator';

export const SIMULATED_SPOT_FIXTURE_USD: RawSpotPrice = {
  symbol: 'XAU',
  priceUSD: 2700.00,
  source: 'SIMULATED_LOCAL_DEV_FIXTURE',
  timestamp: '2026-11-22T12:00:00.000Z',
  latencyMs: 15,
};

export const SIMULATED_SAR_EXCHANGE_FIXTURE: ExchangeRateInfo = {
  currencyCode: 'SAR',
  rateToUSD: 3.750000,
  isPegged: true,
  source: 'SAMA_SIMULATED_FIXED_PEG',
  timestamp: '2026-11-22T12:00:00.000Z',
};

/**
 * Returns a fully simulated price state for Saudi Arabia (for local development UI rendering)
 */
export function getSimulatedSaudiPriceState(): TraceablePriceState {
  return buildTraceablePriceState(
    SIMULATED_SPOT_FIXTURE_USD,
    SIMULATED_SAR_EXCHANGE_FIXTURE,
    COUNTRIES.SA,
    true // isSimulated = true
  );
}
