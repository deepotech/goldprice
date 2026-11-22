/**
 * Data Status System (Task 7 & 8)
 * State machine managing explicit freshness and market schedule states:
 * LIVE | DELAYED | STALE | MARKET_CLOSED | PROVIDER_ERROR | SIMULATED | UNAVAILABLE
 *
 * Upgraded in Phase 3 to support:
 * - London Europe/London timezone-aware schedule with British Summer Time (BST) / GMT transitions.
 * - Separation of Market Schedule State (Open/Closed) from Data Quality State.
 * - Provider errors and severely stale data are never hidden by market closure.
 */

import { DataFreshnessStatus } from '@/domain/pricing/types';

export interface LondonMarketTime {
  weekday: number; // 0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday
  hour: number;
  minute: number;
  isBST: boolean;
  timeZoneString: string;
}

/**
 * Resolves current time in Europe/London timezone using standard Intl API.
 * Correctly accounts for GMT (UTC+0 in winter) and BST (UTC+1 in summer).
 */
export function getLondonMarketTime(date: Date = new Date()): LondonMarketTime {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/London',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
    timeZoneName: 'short',
  });

  const parts = formatter.formatToParts(date);
  let weekdayStr = '';
  let hour = 0;
  let minute = 0;
  let timeZoneString = 'GMT';

  for (const part of parts) {
    if (part.type === 'weekday') weekdayStr = part.value;
    else if (part.type === 'hour') hour = parseInt(part.value, 10);
    else if (part.type === 'minute') minute = parseInt(part.value, 10);
    else if (part.type === 'timeZoneName') timeZoneString = part.value;
  }

  if (hour === 24) hour = 0;

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  const weekday = weekdayMap[weekdayStr] ?? date.getUTCDay();
  const isBST = timeZoneString.includes('BST') || timeZoneString.includes('GMT+1');

  return { weekday, hour, minute, isBST, timeZoneString };
}

/**
 * Checks whether global precious metals spot markets (LBMA / COMEX) are closed for the weekend.
 * Exact London Time Schedule:
 * - Market closes: Friday 21:00 London local time (21:00 UTC in GMT winter, 20:00 UTC in BST summer)
 * - Market opens: Sunday 22:00 London local time (22:00 UTC in GMT winter, 21:00 UTC in BST summer)
 */
export function isGlobalGoldMarketClosed(date: Date = new Date()): boolean {
  const { weekday, hour, minute } = getLondonMarketTime(date);
  const timeInMinutes = hour * 60 + minute;

  // Friday after 21:00 London local time
  if (weekday === 5 && timeInMinutes >= 21 * 60) {
    return true;
  }

  // Saturday (all day)
  if (weekday === 6) {
    return true;
  }

  // Sunday before 22:00 London local time
  if (weekday === 0 && timeInMinutes < 22 * 60) {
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

export interface DetailedStatusReport {
  overallStatus: DataFreshnessStatus;
  marketScheduleState: 'MARKET_OPEN' | 'MARKET_CLOSED';
  dataQualityState: 'HEALTHY' | 'DELAYED' | 'STALE' | 'PROVIDER_ERROR' | 'SIMULATED' | 'UNAVAILABLE';
  ageSeconds?: number;
  isBST: boolean;
  londonTimeStr: string;
}

/**
 * Evaluates comprehensive status separating market hours from data quality.
 */
export function evaluateMarketAndDataStatus(
  params: StatusEvaluationParams
): DetailedStatusReport {
  const now = params.referenceTime ?? new Date();
  const londonTime = getLondonMarketTime(now);
  const marketClosed = isGlobalGoldMarketClosed(now);
  const marketScheduleState = marketClosed ? 'MARKET_CLOSED' : 'MARKET_OPEN';

  let dataQualityState: DetailedStatusReport['dataQualityState'] = 'HEALTHY';
  let ageSeconds: number | undefined;

  if (params.isSimulated) {
    dataQualityState = 'SIMULATED';
  } else if (!params.hasValidData) {
    dataQualityState = 'UNAVAILABLE';
  } else if (params.hasProviderError) {
    dataQualityState = 'PROVIDER_ERROR';
  } else if (params.sourceTimestamp) {
    const srcDate = new Date(params.sourceTimestamp);
    if (!Number.isNaN(srcDate.getTime())) {
      ageSeconds = Math.max(0, Math.floor((now.getTime() - srcDate.getTime()) / 1000));
      if (ageSeconds > 1800) {
        dataQualityState = 'STALE';
      } else if (ageSeconds > 120) {
        dataQualityState = 'DELAYED';
      }
    }
  }

  const overallStatus = deriveDataFreshnessStatus(params);

  return {
    overallStatus,
    marketScheduleState,
    dataQualityState,
    ageSeconds,
    isBST: londonTime.isBST,
    londonTimeStr: `${londonTime.hour.toString().padStart(2, '0')}:${londonTime.minute.toString().padStart(2, '0')} ${londonTime.timeZoneString}`,
  };
}

/**
 * Derives the authoritative DataFreshnessStatus according to regulatory and technical rules.
 * Precedence Order:
 * 1. SIMULATED (explicit testing mode always distinguishable)
 * 2. UNAVAILABLE (no valid data exists)
 * 3. PROVIDER_ERROR (upstream failure must never be masked by market hours)
 * 4. STALE (> 72 hours age during weekend, or > 1800s during open market)
 * 5. MARKET_CLOSED (valid weekend closing observation)
 * 6. LIVE (fresh source observation <= 120s)
 * 7. DELAYED (<= 1800s)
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

  // 3. Provider error with fallback retained - MUST NOT be masked by market close
  if (params.hasProviderError && params.isFallback) {
    return 'PROVIDER_ERROR';
  }

  const now = params.referenceTime ?? new Date();
  const marketClosed = isGlobalGoldMarketClosed(now);

  // Compute age from source timestamp
  let ageSeconds = 0;
  let hasValidTimestamp = false;

  if (params.sourceTimestamp) {
    const sourceDate = new Date(params.sourceTimestamp);
    if (!Number.isNaN(sourceDate.getTime())) {
      ageSeconds = Math.max(0, Math.floor((now.getTime() - sourceDate.getTime()) / 1000));
      hasValidTimestamp = true;
    }
  }

  // 4. Stale data check:
  // If age exceeds 72 hours (longer than an entire weekend), data is STALE even if market is closed.
  // A market closed status cannot validate arbitrary multi-day old data.
  if (hasValidTimestamp && ageSeconds > 72 * 3600) {
    return 'STALE';
  }

  // 5. Global Market Weekend Schedule
  if (marketClosed) {
    return 'MARKET_CLOSED';
  }

  // 6. Open Market Freshness evaluation
  if (!hasValidTimestamp) {
    return 'DELAYED';
  }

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
