/**
 * Scheduled Refresh Service (Phase 6.2 / Remediated 6.2.2)
 *
 * - Authenticates internal cron calls using CRON_SECRET with constant-time comparison.
 * - Acquires an ownership-aware distributed lock (Redis SET NX EX + Lua compare-delete)
 *   so overlapping scheduler executions never run concurrently and a failed run cannot
 *   release another execution's lock.
 * - Respects market closure logic (isGlobalGoldMarketClosed): when closed, NEVER calls
 *   the upstream gold provider; if forceFx=true, refreshes FX only via FxService.
 * - Preserves all licensing gates (allowsPermanentStorage = false).
 * - Recommended gold refresh interval (default 300s) is configurable and pending final
 *   provider commercial confirmation.
 */

import crypto from 'node:crypto';
import { ISharedCacheAdapter } from '@/lib/cache/types';
import { getCacheAdapter } from '@/lib/cache/cache-factory';
import { RedisCacheAdapter } from '@/lib/cache/redis-cache';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';
import { buildIsolatedCacheKey, resolveCurrentEnvironment } from '@/domain/environment/environment-guard';
import { isGlobalGoldMarketClosed } from '@/domain/status/data-status-manager';
import { PricingService, defaultPricingService } from '@/domain/pricing/pricing-service';
import { FxService, defaultFxService } from '@/domain/fx/fx-service';
import { COUNTRIES, SupportedCountryCode } from '@/config/countries.config';
import { recordMonitoringEvent } from '@/lib/monitoring/logger';

export const DEFAULT_GOLD_REFRESH_INTERVAL_SECONDS = 300; // Conservative 5m; pending gold-api.com commercial confirmation
export const DEFAULT_CRON_LOCK_TTL_SECONDS = 45;

export function resolveGoldRefreshIntervalSeconds(): number {
  const raw = process.env.GOLD_REFRESH_INTERVAL_SECONDS;
  if (!raw) return DEFAULT_GOLD_REFRESH_INTERVAL_SECONDS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 60 || parsed > 3600) {
    return DEFAULT_GOLD_REFRESH_INTERVAL_SECONDS;
  }
  return parsed;
}

export function verifyCronAuthorization(authHeader: string | null): {
  authorized: boolean;
  reason?: 'MISSING_SECRET_CONFIG' | 'MISSING_HEADER' | 'INVALID_SCHEME' | 'INVALID_TOKEN';
} {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret || expectedSecret.length < 16) {
    return { authorized: false, reason: 'MISSING_SECRET_CONFIG' };
  }

  if (!authHeader) {
    return { authorized: false, reason: 'MISSING_HEADER' };
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return { authorized: false, reason: 'INVALID_SCHEME' };
  }

  const providedToken = parts[1];
  const expectedDigest = crypto.createHash('sha256').update(expectedSecret).digest();
  const providedDigest = crypto.createHash('sha256').update(providedToken).digest();

  if (!crypto.timingSafeEqual(expectedDigest, providedDigest)) {
    return { authorized: false, reason: 'INVALID_TOKEN' };
  }

  return { authorized: true };
}

export interface CronRefreshResult {
  success: boolean;
  skipped: boolean;
  skipReason?: 'LOCK_ALREADY_HELD' | 'MARKET_CLOSED';
  goldRefreshed: boolean;
  fxRefreshed: boolean;
  marketStatus: 'OPEN' | 'CLOSED';
  dataStatus?: string;
  fxStatus?: string;
  provider?: string;
  lockReleased: boolean;
  goldRefreshIntervalSeconds: number;
  executedAt: string;
  error?: string;
}

export class CronRefreshService {
  private readonly cache: ISharedCacheAdapter;
  private readonly pricingService: PricingService;
  private readonly fxService: FxService;

  constructor(options?: {
    cacheAdapter?: ISharedCacheAdapter;
    pricingService?: PricingService;
    fxService?: FxService;
  }) {
    this.cache = options?.cacheAdapter ?? getCacheAdapter();
    this.pricingService = options?.pricingService ?? defaultPricingService;
    this.fxService = options?.fxService ?? defaultFxService;
  }

  private async acquireDistributedLock(
    lockKey: string,
    ownerToken: string,
    ttlSeconds: number
  ): Promise<boolean> {
    if (this.cache instanceof RedisCacheAdapter) {
      return this.cache.acquireLock(lockKey, ownerToken, ttlSeconds);
    }
    if (this.cache instanceof InMemoryCacheAdapter) {
      return this.cache.acquireLock(lockKey, ownerToken, ttlSeconds);
    }
    const existing = await this.cache.get<string>(lockKey);
    if (existing) return false;
    await this.cache.set(lockKey, ownerToken, ttlSeconds);
    return true;
  }

  private async releaseDistributedLock(lockKey: string, ownerToken: string): Promise<boolean> {
    if (this.cache instanceof RedisCacheAdapter) {
      return this.cache.releaseLock(lockKey, ownerToken);
    }
    if (this.cache instanceof InMemoryCacheAdapter) {
      return this.cache.releaseLock(lockKey, ownerToken);
    }
    const existing = await this.cache.get<string>(lockKey);
    if (existing !== ownerToken) return false;
    return this.cache.delete(lockKey);
  }

  async runRefresh(options?: {
    countryCode?: SupportedCountryCode;
    forceFx?: boolean;
    lockTtlSeconds?: number;
  }): Promise<CronRefreshResult> {
    const executedAt = new Date().toISOString();
    const countryCode = options?.countryCode ?? 'SA';
    const country = COUNTRIES[countryCode] ?? COUNTRIES.SA;
    const env = resolveCurrentEnvironment();
    const environment = env === 'SIMULATED' ? 'DEVELOPMENT' : env;
    const lockKey = buildIsolatedCacheKey(environment, `lock:cron:refresh:${countryCode.toLowerCase()}`);
    const ownerToken = crypto.randomUUID();
    const lockTtl = options?.lockTtlSeconds ?? DEFAULT_CRON_LOCK_TTL_SECONDS;
    const goldRefreshIntervalSeconds = resolveGoldRefreshIntervalSeconds();

    const lockAcquired = await this.acquireDistributedLock(lockKey, ownerToken, lockTtl);
    if (!lockAcquired) {
      return {
        success: true,
        skipped: true,
        skipReason: 'LOCK_ALREADY_HELD',
        goldRefreshed: false,
        fxRefreshed: false,
        marketStatus: isGlobalGoldMarketClosed() ? 'CLOSED' : 'OPEN',
        lockReleased: false,
        goldRefreshIntervalSeconds,
        executedAt,
      };
    }

    let resultPayload: CronRefreshResult;
    try {
      const marketClosed = isGlobalGoldMarketClosed();

      // Market closed & no forceFx -> skip upstream calls completely
      if (marketClosed && !options?.forceFx) {
        resultPayload = {
          success: true,
          skipped: true,
          skipReason: 'MARKET_CLOSED',
          goldRefreshed: false,
          fxRefreshed: false,
          marketStatus: 'CLOSED',
          dataStatus: 'MARKET_CLOSED',
          lockReleased: false,
          goldRefreshIntervalSeconds,
          executedAt,
        };
      } else if (marketClosed && options?.forceFx) {
        // Market closed & forceFx=true -> refresh FX ONLY; never call upstream gold provider
        const fxRes = await this.fxService.getRate(country.currency.code, {
          environment,
          bypassCache: true,
        });

        if (!fxRes.success) {
          recordMonitoringEvent('fx_provider_failure', 'warn', {
            currency: country.currency.code,
            status: fxRes.freshnessStatus,
            code: fxRes.errorCode ?? 'FX_REFRESH_FAILED',
          });
        } else if (fxRes.isStale || fxRes.freshnessStatus === 'STALE') {
          recordMonitoringEvent('stale_fx_data', 'warn', {
            provider: fxRes.metadata?.fxProvider,
            status: fxRes.freshnessStatus,
            currency: country.currency.code,
          });
        } else {
          recordMonitoringEvent('fx_provider_success', 'info', {
            provider: fxRes.metadata?.fxProvider,
            status: fxRes.freshnessStatus,
            currency: country.currency.code,
          });
        }

        resultPayload = {
          success: fxRes.success,
          skipped: false,
          goldRefreshed: false,
          fxRefreshed: fxRes.success,
          marketStatus: 'CLOSED',
          dataStatus: 'MARKET_CLOSED',
          fxStatus: fxRes.freshnessStatus,
          provider: fxRes.metadata?.fxProvider ?? 'NONE',
          lockReleased: false,
          goldRefreshIntervalSeconds,
          executedAt,
          ...(fxRes.success ? {} : { error: 'FX refresh failed while market closed.' }),
        };
      } else {
        // Market open -> normal gold + FX refresh via PricingService
        const result = await this.pricingService.getCurrentPrices({
          countryCode,
          bypassCache: true,
          environment,
        });

        const fxMeta = result.prices.sourceMetadata.fxMetadata;
        const fxRefreshed = Boolean(fxMeta && !fxMeta.fxCached);

        if (result.status === 'STALE' || result.status === 'PROVIDER_ERROR') {
          recordMonitoringEvent('stale_gold_data', 'warn', {
            provider: result.provider,
            status: result.status,
            currency: result.prices.currency,
          });
        }
        if (fxMeta && (fxMeta.fxIsStale || fxMeta.fxFreshnessStatus === 'STALE')) {
          recordMonitoringEvent('stale_fx_data', 'warn', {
            provider: fxMeta.fxProvider,
            status: fxMeta.fxFreshnessStatus,
            currency: fxMeta.fxTargetCurrency,
          });
        }

        recordMonitoringEvent('ingestion_job_success', 'info', {
          provider: result.provider,
          status: result.status,
          currency: result.prices.currency,
        });

        resultPayload = {
          success: true,
          skipped: false,
          goldRefreshed: true,
          fxRefreshed,
          marketStatus: 'OPEN',
          dataStatus: result.status,
          fxStatus: fxMeta?.fxFreshnessStatus ?? 'UNAVAILABLE',
          provider: result.provider,
          lockReleased: false,
          goldRefreshIntervalSeconds,
          executedAt,
        };
      }
    } catch (err: unknown) {
      const message = (err as Error)?.message || 'Scheduled refresh failed';
      recordMonitoringEvent('ingestion_job_failure', 'error', {
        code: 'CRON_REFRESH_FAILED',
        message,
      });

      resultPayload = {
        success: false,
        skipped: false,
        goldRefreshed: false,
        fxRefreshed: false,
        marketStatus: isGlobalGoldMarketClosed() ? 'CLOSED' : 'OPEN',
        lockReleased: false,
        goldRefreshIntervalSeconds,
        executedAt,
        error: 'Scheduled refresh failed safely; see sanitized logs.',
      };
    } finally {
      const released = await this.releaseDistributedLock(lockKey, ownerToken);
      resultPayload!.lockReleased = released;
    }

    return resultPayload;
  }
}

export const defaultCronRefreshService = new CronRefreshService();
