/**
 * Pricing Service Coordinator (Phase 2 Core Service)
 * Orchestrates Cache, Multi-Provider Fetching, Data Validation,
 * Anomaly Detection, Engine Calculation, and History Persistence.
 */

import { COUNTRIES, SupportedCountryCode } from '@/config/countries.config';
import { ISharedCacheAdapter } from '@/lib/cache/types';
import { getCacheAdapter } from '@/lib/cache/cache-factory';
import { GoldApiComProvider } from '@/providers/gold-api-com.provider';
import { MetalsAPIProvider } from '@/providers/metals-api.provider';
import { IGoldPriceProvider, ProviderFetchResult } from '@/providers/types';
import { validateCandidateTick, LastKnownValidTick } from '@/domain/validation/data-validator';
import { defaultAnomalyDetector, AnomalyReport } from '@/domain/anomaly/anomaly-detector';
import { deriveDataFreshnessStatus } from '@/domain/status/data-status-manager';
import { calculateGoldPrices, calculateSaudiGoldPrices } from './engine';
import { PricingEngineOutput, DataFreshnessStatus } from './types';
import { FxService, defaultFxService } from '@/domain/fx/fx-service';
import { getArabCurrencySpec } from '@/domain/fx/currency-coverage';
import { IPriceHistoryRepository } from '@/domain/history/types';
import { getPriceHistoryRepository } from '@/domain/history/history-repository-factory';
import { IPriceSnapshotRepository } from '@/domain/snapshot/types';
import { getPriceSnapshotRepository } from '@/domain/snapshot/snapshot-repository-factory';
import { IAnomalyAuditRepository } from '@/domain/anomaly/types';
import { getAnomalyAuditRepository } from '@/domain/anomaly/anomaly-repository-factory';
import { IProviderHealthRepository } from '@/domain/monitoring/types';
import { getProviderHealthRepository } from '@/domain/monitoring/provider-health-factory';
import { DataEnvironment } from '@/domain/environment/types';
import {
  buildIsolatedCacheKey,
  resolveCurrentEnvironment,
  assertSimulationAllowed,
} from '@/domain/environment/environment-guard';
import { SIMULATED_SPOT_FIXTURE_USD, SIMULATED_SAR_EXCHANGE_FIXTURE } from './fixtures';

export interface GetPricesOptions {
  countryCode?: SupportedCountryCode;
  currencyCode?: string;
  forceSimulation?: boolean;
  bypassCache?: boolean;
  environment?: DataEnvironment;
  allowPegFallback?: boolean;
}

export interface PricingServiceResult {
  prices: PricingEngineOutput;
  status: DataFreshnessStatus;
  provider: string;
  anomalyReport?: AnomalyReport;
  isFallback: boolean;
  cached: boolean;
}

export class PricingService {
  private primaryProvider: IGoldPriceProvider;
  private backupProvider: IGoldPriceProvider;
  private cache: ISharedCacheAdapter;
  private historyRepo: IPriceHistoryRepository;
  private snapshotRepo: IPriceSnapshotRepository;
  private anomalyRepo: IAnomalyAuditRepository;
  private healthRepo: IProviderHealthRepository;
  private fxService: FxService;
  private lastKnownValidTick?: LastKnownValidTick;

  constructor(options?: {
    primaryProvider?: IGoldPriceProvider;
    backupProvider?: IGoldPriceProvider;
    cacheAdapter?: ISharedCacheAdapter;
    historyRepository?: IPriceHistoryRepository;
    snapshotRepository?: IPriceSnapshotRepository;
    anomalyRepository?: IAnomalyAuditRepository;
    providerHealthRepository?: IProviderHealthRepository;
    fxService?: FxService;
  }) {
    this.primaryProvider = options?.primaryProvider ?? new GoldApiComProvider();
    this.backupProvider = options?.backupProvider ?? new MetalsAPIProvider();
    this.cache = options?.cacheAdapter ?? getCacheAdapter();
    this.historyRepo = options?.historyRepository ?? getPriceHistoryRepository();
    this.snapshotRepo = options?.snapshotRepository ?? getPriceSnapshotRepository();
    this.anomalyRepo = options?.anomalyRepository ?? getAnomalyAuditRepository();
    this.healthRepo = options?.providerHealthRepository ?? getProviderHealthRepository();
    this.fxService = options?.fxService ?? defaultFxService;
  }

  /**
   * Retrieves current validated gold prices.
   */
  async getCurrentPrices(options?: GetPricesOptions): Promise<PricingServiceResult> {
    const countryCode = options?.countryCode ?? 'SA';
    const country = COUNTRIES[countryCode] ?? COUNTRIES.SA;
    const targetCurrency = (options?.currencyCode ?? country.currency.code).trim().toUpperCase();
    const isSimulated = options?.forceSimulation ?? false;
    assertSimulationAllowed(isSimulated);
    const resolvedEnv = resolveCurrentEnvironment();
    const environment: DataEnvironment =
      options?.environment ??
      (isSimulated ? 'SIMULATED' : resolvedEnv === 'SIMULATED' ? 'DEVELOPMENT' : resolvedEnv);

    // 1. Simulation Path (Local Dev / Testing)
    if (isSimulated) {
      const now = new Date().toISOString();
      const prices = calculateSaudiGoldPrices({
        spotPriceUSD: SIMULATED_SPOT_FIXTURE_USD.priceUSD,
        spotPriceCurrency: 'USD',
        usdToSarRate: SIMULATED_SAR_EXCHANGE_FIXTURE.rateToUSD,
        sourceProvider: 'SIMULATED_LOCAL_DEV_FIXTURE',
        sourceTimestamp: SIMULATED_SPOT_FIXTURE_USD.timestamp,
        retrievalTimestamp: now,
        dataStatus: 'SIMULATED',
        isSimulated: true,
      });

      return {
        prices,
        status: 'SIMULATED',
        provider: 'SIMULATED_FIXTURE',
        isFallback: false,
        cached: false,
      };
    }

    // 2. Check Cache with Environment Isolation
    const cacheSuffix =
      targetCurrency === country.currency.code
        ? `gold:prices:${countryCode.toLowerCase()}`
        : `gold:prices:${countryCode.toLowerCase()}:${targetCurrency.toLowerCase()}`;
    const cacheKey = buildIsolatedCacheKey(environment, cacheSuffix);
    if (!options?.bypassCache) {
      const cached = await this.cache.get<PricingEngineOutput>(cacheKey);
      if (cached) {
        return {
          prices: cached,
          status: cached.dataFreshnessStatus,
          provider: cached.sourceMetadata.sourceProvider,
          isFallback: false,
          cached: true,
        };
      }
    }

    // 3. Attempt Primary Provider (GoldAPI)
    let fetchResult: ProviderFetchResult;
    let isFallback = false;

    if (this.primaryProvider.isConfigured) {
      fetchResult = await this.primaryProvider.fetchSpotPriceUSD();
    } else if (this.backupProvider.isConfigured) {
      fetchResult = await this.backupProvider.fetchSpotPriceUSD();
      isFallback = true;
    } else {
      // Neither provider is configured
      fetchResult = {
        success: false,
        providerName: 'NONE',
        retrievalTimestamp: new Date().toISOString(),
        errorCode: 'NOT_CONFIGURED',
        error: 'No price provider is configured in environment variables (GOLDAPI_KEY / METALS_API_KEY)',
      };
    }

    // If primary failed and backup configured, engage backup
    if (!fetchResult.success && !isFallback && this.backupProvider.isConfigured) {
      fetchResult = await this.backupProvider.fetchSpotPriceUSD();
      isFallback = true;
    }

    // Record Provider Health Observation
    if (fetchResult.providerName !== 'NONE') {
      try {
        await this.healthRepo.recordHealth({
          provider: fetchResult.providerName,
          status: fetchResult.success ? 'READY' : 'DEGRADED',
          isConfigured: true,
          isAvailable: fetchResult.success,
          lastSuccessfulRequestAt: fetchResult.success ? fetchResult.retrievalTimestamp : undefined,
          lastFailedRequestAt: !fetchResult.success ? fetchResult.retrievalTimestamp : undefined,
          consecutiveFailures: fetchResult.success ? 0 : 1,
          lastErrorCode: fetchResult.errorCode,
          lastLatencyMs: fetchResult.latencyMs,
          environment,
          checkedAt: new Date().toISOString(),
        });
      } catch {
        // Health recording failure should not block pricing delivery
      }
    }

    // 4. Handle Outage / Failure: Fallback to Last Known Valid Price if available
    if (!fetchResult.success || !fetchResult.spotPriceUSD) {
      const staleCache = await this.cache.getStale<PricingEngineOutput>(cacheKey);
      if (staleCache) {
        const fallbackPrices: PricingEngineOutput = {
          ...staleCache.value,
          dataFreshnessStatus: 'PROVIDER_ERROR',
        };
        return {
          prices: fallbackPrices,
          status: 'PROVIDER_ERROR',
          provider: fallbackPrices.sourceMetadata.sourceProvider,
          isFallback: true,
          cached: true,
        };
      }

      // No fallback available -> Return unavailable state error
      throw new Error(
        `PRICE_DATA_UNAVAILABLE: ${fetchResult.error || 'All upstream gold price feeds failed'}`
      );
    }

    // 5. Resolve FX Rate & Validate Tick
    const pegFallback =
      country.currency.code === targetCurrency &&
      country.exchangeRate.isPeggedToUSD &&
      country.exchangeRate.officialPegRateToUSD
        ? {
            rate: country.exchangeRate.officialPegRateToUSD,
            sourceName: country.exchangeRate.sourceName,
          }
        : undefined;

    const fxResolution = await this.fxService.getRate(targetCurrency, {
      environment,
      bypassCache: options?.bypassCache,
      allowPegFallback: options?.allowPegFallback ?? false,
      pegFallback,
    });

    if (!fxResolution.success || fxResolution.rate === undefined) {
      throw new Error(
        `PRICE_DATA_UNAVAILABLE: FX rate unavailable for ${targetCurrency} (${fxResolution.error || fxResolution.errorCode})`
      );
    }

    const rateToUSD = fxResolution.rate;
    const validation = validateCandidateTick(
      {
        spotPriceUSD: fetchResult.spotPriceUSD,
        currency: 'USD',
        sourceTimestamp: fetchResult.sourceTimestamp ?? fetchResult.retrievalTimestamp,
        retrievalTimestamp: fetchResult.retrievalTimestamp,
        usdToSarRate: rateToUSD,
        providerName: fetchResult.providerName,
      },
      this.lastKnownValidTick,
      { targetCurrency }
    );

    if (!validation.isValid) {
      throw new Error(`DATA_VALIDATION_FAILED: [${validation.code}] ${validation.errorMessage}`);
    }

    // 6. Anomaly Detection Layer
    const anomalyReport = defaultAnomalyDetector.evaluateTick({
      candidatePriceUSD: validation.validatedSpotUSD!,
      candidateTimestamp: validation.sourceTimestampISO!,
      providerName: fetchResult.providerName,
      rawPayload: fetchResult.rawPayload,
      previousPriceUSD: this.lastKnownValidTick?.spotPriceUSD,
      previousTimestamp: this.lastKnownValidTick?.sourceTimestamp,
    });

    // Persist Anomaly Event if detected
    if (anomalyReport.isAnomaly) {
      try {
        await this.anomalyRepo.saveEvent({
          provider: fetchResult.providerName,
          eventType: anomalyReport.status,
          severity: anomalyReport.action === 'REJECT_SUSPICIOUS' ? 'CRITICAL' : 'WARNING',
          action: anomalyReport.action,
          originalPriceUSD: anomalyReport.candidatePriceUSD,
          referencePriceUSD: anomalyReport.previousPriceUSD,
          secondaryPriceUSD: anomalyReport.secondaryPriceUSD,
          changePercent: anomalyReport.changePercent,
          secondaryDiffPercent: anomalyReport.secondaryDiffPercent,
          sourceTimestamp: anomalyReport.candidateTimestamp,
          verificationStatus: anomalyReport.status,
          reasonAr: anomalyReport.reasonAr,
          environment,
          isSimulated: false,
          metadata: anomalyReport.rawPayload as Record<string, unknown> | undefined,
        });
      } catch {
        // Anomaly audit failure handled explicitly
      }
    }

    if (anomalyReport.action === 'REJECT_SUSPICIOUS') {
      // Reject corrupted tick and engage fallback
      const staleCache = await this.cache.getStale<PricingEngineOutput>(cacheKey);
      if (staleCache) {
        return {
          prices: { ...staleCache.value, dataFreshnessStatus: 'STALE' },
          status: 'STALE',
          provider: staleCache.value.sourceMetadata.sourceProvider,
          anomalyReport,
          isFallback: true,
          cached: true,
        };
      }
      throw new Error(`ANOMALY_REJECTED: ${anomalyReport.reasonAr}`);
    }

    // 7. Derive Freshness Status
    const freshnessStatus = deriveDataFreshnessStatus({
      isSimulated: false,
      hasProviderError: false,
      hasValidData: true,
      sourceTimestamp: validation.sourceTimestampISO,
    });

    // 8. Calculate Prices via Multi-Currency Pricing Engine
    const currencySpec = getArabCurrencySpec(targetCurrency);
    const displayDecimals =
      country.currency.code === targetCurrency
        ? country.currency.fractionDigits
        : (currencySpec?.displayDecimals ?? 2);

    const calculatedPrices = calculateGoldPrices({
      spotPriceUSD: validation.validatedSpotUSD!,
      spotPriceCurrency: 'USD',
      usdToSarRate: rateToUSD,
      targetCurrency,
      displayDecimals,
      sourceProvider: fetchResult.providerName,
      sourceTimestamp: validation.sourceTimestampISO!,
      retrievalTimestamp: validation.retrievalTimestampISO!,
      dataStatus: freshnessStatus,
      isSimulated: false,
      fxMetadata: fxResolution.metadata,
    });

    // 9. Update Cache (TTL = 60 seconds)
    await this.cache.set(cacheKey, calculatedPrices, 60);

    // 10. Update Last Known Valid Tick
    this.lastKnownValidTick = {
      spotPriceUSD: validation.validatedSpotUSD!,
      sourceTimestamp: validation.sourceTimestampISO!,
      retrievalTimestamp: validation.retrievalTimestampISO!,
      providerName: fetchResult.providerName,
    };

    // 11. Persist Price Snapshot & History (Gated by provider historical storage licensing)
    const activeProvider = isFallback ? this.backupProvider : this.primaryProvider;
    const fxAllowsPermanentStorage = Boolean(fxResolution.metadata?.fxAllowsPermanentStorage);
    const allowsPermanentStorage =
      activeProvider.allowsPermanentStorage !== false &&
      fetchResult.providerName !== 'gold-api.com' &&
      fxAllowsPermanentStorage;

    if (allowsPermanentStorage) {
      try {
        await this.snapshotRepo.saveSnapshot({
          market: countryCode,
          currency: calculatedPrices.currency,
          spotPriceUSD: validation.validatedSpotUSD!,
          usdToCurrencyRate: rateToUSD,
          price24K: calculatedPrices.carats[24].displayPricePerGram,
          price22K: calculatedPrices.carats[22].displayPricePerGram,
          price21K: calculatedPrices.carats[21].displayPricePerGram,
          price18K: calculatedPrices.carats[18].displayPricePerGram,
          price14K: calculatedPrices.carats[14].displayPricePerGram,
          priceOunceLocal: calculatedPrices.pricePerTroyOunceSAR.display,
          sourceProvider: fetchResult.providerName,
          sourceTimestamp: validation.sourceTimestampISO!,
          retrievedAt: validation.retrievalTimestampISO!,
          validatedAt: new Date().toISOString(),
          dataStatus: freshnessStatus,
          environment,
          isSimulated: false,
          validationMetadata: {
            anomalyDetected: anomalyReport.isAnomaly,
            anomalySeverity: anomalyReport.isAnomaly ? anomalyReport.status : 'NONE',
            isFallback,
          },
        });
      } catch {
        // Snapshot persistence failure should not block price calculation delivery
      }

      // 12. Persist to History Repository
      for (const carat of [24, 22, 21, 18, 14] as const) {
        const caratData = calculatedPrices.carats[carat];
        await this.historyRepo.saveRecord({
          countryCode,
          carat,
          pricePerGram: caratData.displayPricePerGram,
          currency: calculatedPrices.currency,
          spotPriceUSD: validation.validatedSpotUSD!,
          exchangeRateToUSD: rateToUSD,
          provider: fetchResult.providerName,
          sourceTimestamp: validation.sourceTimestampISO!,
          retrievalTimestamp: validation.retrievalTimestampISO!,
          validationStatus: anomalyReport.isAnomaly ? 'ANOMALY_FLAGGED' : 'VALIDATED',
          environment,
          isSimulated: false,
        });
      }
    }

    return {
      prices: calculatedPrices,
      status: freshnessStatus,
      provider: fetchResult.providerName,
      anomalyReport: anomalyReport.isAnomaly ? anomalyReport : undefined,
      isFallback,
      cached: false,
    };
  }

  getLastKnownValidTick(): LastKnownValidTick | undefined {
    return this.lastKnownValidTick;
  }
}

export const defaultPricingService = new PricingService();
