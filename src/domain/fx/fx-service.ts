/**
 * Centralized FX Rate Service (Phase 5.3.3)
 *
 * Guarantees:
 * - Single centralized USD-based rates cache entry (no per-visitor upstream calls)
 * - In-flight request coalescing for concurrent cache misses
 * - Daily freshness evaluation (DELAYED within 24h-26h daily window, STALE beyond; NEVER labeled LIVE)
 * - Never overwrites valid cached/stale data with invalid or failed provider responses
 * - Explicit UNAVAILABLE state when no valid FX rate exists
 * - Explicit CONFIGURED_PEG_FALLBACK tagging if peg fallback is ever opted in
 */

import { ISharedCacheAdapter } from '@/lib/cache/types';
import { getCacheAdapter } from '@/lib/cache/cache-factory';
import { IFxProvider, FxRatesFetchResult, NormalizedFxRates } from '@/providers/fx-types';
import { ExchangeRateApiProvider } from '@/providers/exchangerate-api.provider';
import { buildIsolatedCacheKey, resolveCurrentEnvironment } from '@/domain/environment/environment-guard';
import { DataEnvironment } from '@/domain/environment/types';
import { DataFreshnessStatus } from '@/domain/pricing/types';
import { FxRateResolution, GetFxRateOptions } from './types';

export const DEFAULT_FX_CACHE_TTL_SECONDS = 43_200; // 12 hours (daily FX data)
const MAX_DAILY_FX_AGE_MS = 26 * 60 * 60 * 1000; // 26 hours (24h update cycle + 2h grace)

export function resolveFxCacheTtlSeconds(): number {
  const raw = process.env.FX_CACHE_TTL_SECONDS;
  if (!raw) return DEFAULT_FX_CACHE_TTL_SECONDS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 60 || parsed > 86_400) {
    return DEFAULT_FX_CACHE_TTL_SECONDS;
  }
  return parsed;
}

/**
 * Evaluates daily FX freshness.
 * Daily FX data is never labeled 'LIVE'; fresh daily data is 'DELAYED',
 * and data past its expected update window is 'STALE'.
 */
export function deriveFxFreshnessStatus(
  fxData: NormalizedFxRates,
  nowMs: number = Date.now()
): { status: DataFreshnessStatus; isStale: boolean } {
  const sourceMs = Date.parse(fxData.sourceTimestamp);
  if (Number.isNaN(sourceMs)) {
    return { status: 'STALE', isStale: true };
  }

  if (fxData.nextUpdateTimestamp) {
    const nextMs = Date.parse(fxData.nextUpdateTimestamp);
    if (!Number.isNaN(nextMs) && nowMs > nextMs + 2 * 60 * 60 * 1000) {
      return { status: 'STALE', isStale: true };
    }
  }

  if (nowMs - sourceMs > MAX_DAILY_FX_AGE_MS) {
    return { status: 'STALE', isStale: true };
  }

  return { status: 'DELAYED', isStale: false };
}

export class FxService {
  private readonly provider: IFxProvider;
  private readonly cache: ISharedCacheAdapter;
  private readonly cacheTtlSeconds: number;
  private readonly inFlightRequests = new Map<string, Promise<FxRatesFetchResult>>();

  constructor(options?: {
    provider?: IFxProvider;
    cacheAdapter?: ISharedCacheAdapter;
    cacheTtlSeconds?: number;
  }) {
    this.provider = options?.provider ?? new ExchangeRateApiProvider();
    this.cache = options?.cacheAdapter ?? getCacheAdapter();
    this.cacheTtlSeconds = options?.cacheTtlSeconds ?? resolveFxCacheTtlSeconds();
  }

  private async fetchWithCoalescing(cacheKey: string): Promise<FxRatesFetchResult> {
    const existing = this.inFlightRequests.get(cacheKey);
    if (existing) {
      return existing;
    }

    const promise = this.provider.fetchUsdRates().finally(() => {
      this.inFlightRequests.delete(cacheKey);
    });

    this.inFlightRequests.set(cacheKey, promise);
    return promise;
  }

  /**
   * Resolves USD -> targetCurrency FX rate centrally.
   */
  async getRate(currencyCode: string, options?: GetFxRateOptions): Promise<FxRateResolution> {
    const targetCurrency = currencyCode.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(targetCurrency)) {
      return {
        success: false,
        targetCurrency,
        freshnessStatus: 'UNAVAILABLE',
        conversionMethod: 'UNAVAILABLE',
        cached: false,
        isStale: false,
        errorCode: 'INVALID_CURRENCY_CODE',
        error: `Invalid currency code '${currencyCode}'`,
      };
    }

    const resolvedEnv = resolveCurrentEnvironment();
    const environment: DataEnvironment =
      options?.environment ?? (resolvedEnv === 'SIMULATED' ? 'DEVELOPMENT' : resolvedEnv);

    // USD -> USD identity
    if (targetCurrency === 'USD') {
      const now = new Date().toISOString();
      return {
        success: true,
        targetCurrency: 'USD',
        rate: 1,
        freshnessStatus: 'DELAYED',
        conversionMethod: 'PROVIDER_OBSERVED',
        cached: false,
        isStale: false,
        metadata: {
          fxProvider: 'USD_BASE_IDENTITY',
          fxBaseCurrency: 'USD',
          fxTargetCurrency: 'USD',
          fxRate: 1,
          fxSourceTimestamp: now,
          fxRetrievalTimestamp: now,
          fxFreshnessStatus: 'DELAYED',
          fxConversionMethod: 'PROVIDER_OBSERVED',
          fxCached: false,
          fxIsStale: false,
          fxAllowsPermanentStorage: false,
          fxLicensingStatus: 'CONFIGURED_REFERENCE',
          fxAttribution: { required: false },
        },
      };
    }

    const cacheKey = buildIsolatedCacheKey(environment, 'fx:usd:rates');

    // 1. Check central cache first
    if (!options?.bypassCache) {
      const cachedRates = await this.cache.get<NormalizedFxRates>(cacheKey);
      if (cachedRates) {
        return this.extractCurrencyFromRates(cachedRates, targetCurrency, true, false);
      }
    }

    // 2. Fetch from upstream provider (coalesced for concurrent requests)
    const fetchResult = await this.fetchWithCoalescing(cacheKey);

    if (fetchResult.success && fetchResult.data) {
      // Cache valid USD rates centrally; never cache invalid responses
      await this.cache.set(cacheKey, fetchResult.data, this.cacheTtlSeconds);
      return this.extractCurrencyFromRates(fetchResult.data, targetCurrency, false, false);
    }

    // 3. Provider failed -> try stale cache without overwriting it
    const staleEntry = await this.cache.getStale<NormalizedFxRates>(cacheKey);
    if (staleEntry?.value) {
      const extracted = this.extractCurrencyFromRates(staleEntry.value, targetCurrency, true, true);
      if (extracted.success && extracted.metadata) {
        return {
          ...extracted,
          freshnessStatus: 'PROVIDER_ERROR',
          isStale: true,
          metadata: {
            ...extracted.metadata,
            fxFreshnessStatus: 'PROVIDER_ERROR',
            fxIsStale: true,
          },
        };
      }
      return extracted;
    }

    // 4. Optional explicit peg fallback (only if caller opted in)
    if (
      options?.allowPegFallback &&
      options.pegFallback &&
      Number.isFinite(options.pegFallback.rate) &&
      options.pegFallback.rate > 0
    ) {
      const now = new Date().toISOString();
      return {
        success: true,
        targetCurrency,
        rate: options.pegFallback.rate,
        freshnessStatus: 'PROVIDER_ERROR',
        conversionMethod: 'CONFIGURED_PEG_FALLBACK',
        cached: false,
        isStale: false,
        metadata: {
          fxProvider: options.pegFallback.sourceName,
          fxBaseCurrency: 'USD',
          fxTargetCurrency: targetCurrency,
          fxRate: options.pegFallback.rate,
          fxSourceTimestamp: now,
          fxRetrievalTimestamp: now,
          fxFreshnessStatus: 'PROVIDER_ERROR',
          fxConversionMethod: 'CONFIGURED_PEG_FALLBACK',
          fxCached: false,
          fxIsStale: false,
          fxAllowsPermanentStorage: false,
          fxLicensingStatus: 'CONFIGURED_REFERENCE',
          fxAttribution: { required: false },
        },
      };
    }

    // 5. Explicit unavailable state
    return {
      success: false,
      targetCurrency,
      freshnessStatus: 'UNAVAILABLE',
      conversionMethod: 'UNAVAILABLE',
      cached: false,
      isStale: false,
      errorCode: 'FX_PROVIDER_UNAVAILABLE',
      error: fetchResult.error || 'FX provider is unavailable and no cached rate exists',
    };
  }

  private extractCurrencyFromRates(
    fxData: NormalizedFxRates,
    targetCurrency: string,
    cached: boolean,
    fromStaleFallback: boolean
  ): FxRateResolution {
    const rate = fxData.rates[targetCurrency];
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
      return {
        success: false,
        targetCurrency,
        freshnessStatus: 'UNAVAILABLE',
        conversionMethod: 'UNAVAILABLE',
        cached,
        isStale: fromStaleFallback,
        errorCode: 'UNSUPPORTED_CURRENCY',
        error: `Currency '${targetCurrency}' is not supported or has no valid rate in ${fxData.providerName}`,
      };
    }

    const freshness = deriveFxFreshnessStatus(fxData);
    const effectiveStatus: DataFreshnessStatus = fromStaleFallback ? 'PROVIDER_ERROR' : freshness.status;

    return {
      success: true,
      targetCurrency,
      rate,
      freshnessStatus: effectiveStatus,
      conversionMethod: 'PROVIDER_OBSERVED',
      cached,
      isStale: fromStaleFallback || freshness.isStale,
      metadata: {
        fxProvider: fxData.providerName,
        fxBaseCurrency: fxData.baseCurrency,
        fxTargetCurrency: targetCurrency,
        fxRate: rate,
        fxSourceTimestamp: fxData.sourceTimestamp,
        fxNextUpdateTimestamp: fxData.nextUpdateTimestamp,
        fxRetrievalTimestamp: fxData.retrievalTimestamp,
        fxFreshnessStatus: effectiveStatus,
        fxConversionMethod: 'PROVIDER_OBSERVED',
        fxCached: cached,
        fxIsStale: fromStaleFallback || freshness.isStale,
        fxAllowsPermanentStorage: false,
        fxLicensingStatus: fxData.licensingStatus,
        fxAttribution: fxData.attribution,
      },
    };
  }
}

export const defaultFxService = new FxService();
