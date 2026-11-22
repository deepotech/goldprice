/**
 * Data Status System (Task 8)
 * State machine managing explicit freshness states:
 * LIVE | DELAYED | STALE | MARKET_CLOSED | PROVIDER_ERROR | SIMULATED | UNAVAILABLE
 *
 * Guarantees:
 * - A price is NEVER labeled LIVE merely because it was calculated recently.
 * - Accurate representation of weekend market close periods.
 * - Strict reflection of provider connectivity and latency.
 */

import { DataFreshnessStatus } from '@/domain/pricing/types';

/**
 * Checks whether global precious metals spot markets (LBMA / COMEX) are closed for the weekend.
 * - Market closes: Friday 21:00 UTC (5:00 PM EST)
 * - Market opens: Sunday 22:00 UTC (6:00 PM EST)
 */
export function isGlobalGoldMarketClosed(date: Date = new Date()): boolean {
  const day = date.getUTCDay(); // 0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const timeInMinutes = hours * 60 + minutes;

  // Friday after 21:00 UTC
  if (day === 5 && timeInMinutes >= 21 * 60) {
    return true;
  }

  // Saturday (all day)
  if (day === 6) {
    return true;
  }

  // Sunday before 22:00 UTC
  if (day === 0 && timeInMinutes < 22 * 60) {
    return true;
  }

  return false;
}

export interface StatusEvaluationParams {
  isSimulated: boolean;
  hasProviderError: boolean;
  hasValidData: boolean;
  sourceTimestamp?: string;
  referenceTime?: Date;
  isFallback?: boolean;
}

/**
 * Derives the authoritative DataFreshnessStatus according to regulatory and technical rules.
 */
export function deriveDataFreshnessStatus(params: StatusEvaluationParams): DataFreshnessStatus {
  // 1. Simulation takes highest explicit precedence
  if (params.isSimulated) {
    return 'SIMULATED';
  }

  // 2. Total unavailability
  if (!params.hasValidData) {
    return 'UNAVAILABLE';
  }

  // 3. Provider error with fallback retained
  if (params.hasProviderError && params.isFallback) {
    return 'PROVIDER_ERROR';
  }

  const now = params.referenceTime ?? new Date();

  // 4. Global Market Weekend Schedule
  if (isGlobalGoldMarketClosed(now)) {
    return 'MARKET_CLOSED';
  }

  // 5. Measure freshness age from source timestamp
  if (!params.sourceTimestamp) {
    return 'DELAYED';
  }

  const sourceDate = new Date(params.sourceTimestamp);
  if (Number.isNaN(sourceDate.getTime())) {
    return 'DELAYED';
  }

  const ageSeconds = Math.max(0, Math.floor((now.getTime() - sourceDate.getTime()) / 1000));

  // Thresholds:
  // <= 120s: LIVE (real-time stream or frequent polling)
  // <= 1800s (30m): DELAYED
  // > 1800s: STALE (emergency retained fallback)
  if (ageSeconds <= 120) {
    return 'LIVE';
  }

  if (ageSeconds <= 1800) {
    return 'DELAYED';
  }

  return 'STALE';
}
