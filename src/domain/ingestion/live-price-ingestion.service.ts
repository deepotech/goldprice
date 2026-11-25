/**
 * Live Price Ingestion Service (Phase 5.4 Controlled Pipeline)
 *
 * Implements the 11-step ingestion lifecycle:
 * 1. Request provider observations (Primary: GoldAPI, Secondary: Metals-API).
 * 2. Validate response structure (Strict Zod schema validation).
 * 3. Validate source timestamps (Epoch verification, clock skew tolerance <= 60s, stale threshold <= 1800s).
 * 4. Validate price units (USD per Troy Ounce).
 * 5. Validate currency (USD, pegged to SAR at 3.75).
 * 6. Run data-quality checks (Decimal range, NaN/Infinity rejection).
 * 7. Detect anomalies (Single-tick volatility spikes and cross-provider discrepancy measurement).
 * 8. Record provider provenance (Source provider explicitly tagged on all records).
 * 9. Persist accepted observations (PriceSnapshot, HistoricalPrice carats, IngestionBatch, AnomalyEvent, ProviderHealth).
 * 10. Update cache ONLY after acceptance (Environment-isolated cache key with 60s TTL).
 * 11. Update system status accurately (Separates observation time, ingestion time, and last valid market observation).
 */

import { COUNTRIES, SupportedCountryCode } from '@/config/countries.config';
import { ISharedCacheAdapter } from '@/lib/cache/types';
import { getCacheAdapter } from '@/lib/cache/cache-factory';
import { GoldApiComProvider } from '@/providers/gold-api-com.provider';
import { MetalsAPIProvider } from '@/providers/metals-api.provider';
import { IGoldPriceProvider, ProviderFetchResult } from '@/providers/types';
import { validateCandidateTick, measureProviderDiscrepancy, LastKnownValidTick } from '@/domain/validation/data-validator';
import { defaultAnomalyDetector, AnomalyReport } from '@/domain/anomaly/anomaly-detector';
import { deriveDataFreshnessStatus } from '@/domain/status/data-status-manager';
import { calculateSaudiGoldPrices } from '@/domain/pricing/engine';
import { PricingEngineOutput, DataFreshnessStatus } from '@/domain/pricing/types';
import { IPriceHistoryRepository } from '@/domain/history/types';
import { getPriceHistoryRepository } from '@/domain/history/history-repository-factory';
import { IPriceSnapshotRepository } from '@/domain/snapshot/types';
import { getPriceSnapshotRepository } from '@/domain/snapshot/snapshot-repository-factory';
import { IIngestionBatchRepository } from './types';
import { getIngestionBatchRepository } from './ingestion-batch-repository-factory';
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
import { SIMULATED_SPOT_FIXTURE_USD, SIMULATED_SAR_EXCHANGE_FIXTURE } from '@/domain/pricing/fixtures';

export interface IngestionOptions {
  countryCode?: SupportedCountryCode;
  forceSimulation?: boolean;
  environment?: DataEnvironment;
  enableCrossProviderValidation?: boolean;
}

export interface IngestionResult {
  success: boolean;
  batchId: string;
  market: SupportedCountryCode;
  status: DataFreshnessStatus;
  spotPriceUSD?: number;
  acceptedProvider?: string;
  sourceObservationTime?: string;
  ingestionTime: string;
  lastValidMarketObservation?: string;
  recordCount: number;
  anomalyReport?: AnomalyReport;
  error?: string;
}

export class LivePriceIngestionService {
  private primaryProvider: IGoldPriceProvider;
  private backupProvider: IGoldPriceProvider;
  private cache: ISharedCacheAdapter;
  private historyRepo: IPriceHistoryRepository;
  private snapshotRepo: IPriceSnapshotRepository;
  private batchRepo: IIngestionBatchRepository;
  private anomalyRepo: IAnomalyAuditRepository;
  private healthRepo: IProviderHealthRepository;
  private lastKnownValidTick?: LastKnownValidTick;
  private lastSuccessfulUpdate?: string;

  constructor(options?: {
    primaryProvider?: IGoldPriceProvider;
    backupProvider?: IGoldPriceProvider;
    cacheAdapter?: ISharedCacheAdapter;
    historyRepository?: IPriceHistoryRepository;
    snapshotRepository?: IPriceSnapshotRepository;
    batchRepository?: IIngestionBatchRepository;
    anomalyRepository?: IAnomalyAuditRepository;
    providerHealthRepository?: IProviderHealthRepository;
  }) {
    this.primaryProvider = options?.primaryProvider ?? new GoldApiComProvider();
    this.backupProvider = options?.backupProvider ?? new MetalsAPIProvider();
    this.cache = options?.cacheAdapter ?? getCacheAdapter();
    this.historyRepo = options?.historyRepository ?? getPriceHistoryRepository();
    this.snapshotRepo = options?.snapshotRepository ?? getPriceSnapshotRepository();
    this.batchRepo = options?.batchRepository ?? getIngestionBatchRepository();
    this.anomalyRepo = options?.anomalyRepository ?? getAnomalyAuditRepository();
    this.healthRepo = options?.providerHealthRepository ?? getProviderHealthRepository();
  }

  /**
   * Executes a single, strictly controlled ingestion cycle.
   */
  async ingestPrices(options?: IngestionOptions): Promise<IngestionResult> {
    const countryCode = options?.countryCode ?? 'SA';
    const country = COUNTRIES[countryCode] ?? COUNTRIES.SA;
    const isSimulated = options?.forceSimulation ?? false;
    assertSimulationAllowed(isSimulated);

    const resolvedEnv = resolveCurrentEnvironment();
    const environment: DataEnvironment =
      options?.environment ??
      (isSimulated ? 'SIMULATED' : resolvedEnv === 'SIMULATED' ? 'DEVELOPMENT' : resolvedEnv);

    const ingestionTime = new Date().toISOString();
    const batchId = `batch_${countryCode}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // ─── 1. SIMULATION PATH (Dev / Testing) ──────────────────────────────────
    if (isSimulated) {
      const prices = calculateSaudiGoldPrices({
        spotPriceUSD: SIMULATED_SPOT_FIXTURE_USD.priceUSD,
        spotPriceCurrency: 'USD',
        usdToSarRate: SIMULATED_SAR_EXCHANGE_FIXTURE.rateToUSD,
        sourceProvider: 'SIMULATED_LOCAL_DEV_FIXTURE',
        sourceTimestamp: SIMULATED_SPOT_FIXTURE_USD.timestamp,
        retrievalTimestamp: ingestionTime,
        dataStatus: 'SIMULATED',
        isSimulated: true,
      });

      await this.batchRepo.recordBatch({
        batchId,
        provider: 'SIMULATED_FIXTURE',
        market: countryCode,
        sourceTimestamp: SIMULATED_SPOT_FIXTURE_USD.timestamp,
        retrievedAt: ingestionTime,
        environment: 'SIMULATED',
        isSimulated: true,
        status: 'SUCCESS',
        recordCount: 5,
      });

      return {
        success: true,
        batchId,
        market: countryCode,
        status: 'SIMULATED',
        spotPriceUSD: SIMULATED_SPOT_FIXTURE_USD.priceUSD,
        acceptedProvider: 'SIMULATED_FIXTURE',
        sourceObservationTime: SIMULATED_SPOT_FIXTURE_USD.timestamp,
        ingestionTime,
        lastValidMarketObservation: SIMULATED_SPOT_FIXTURE_USD.timestamp,
        recordCount: 5,
      };
    }

    // ─── 2. REQUEST OBSERVATIONS (Step 1) ─────────────────────────────────────
    let primaryResult: ProviderFetchResult | null = null;
    let secondaryResult: ProviderFetchResult | null = null;

    if (this.primaryProvider.isConfigured) {
      primaryResult = await this.primaryProvider.fetchSpotPriceUSD();
    }

    // Check secondary provider if cross-validation enabled or primary failed
    if (this.backupProvider.isConfigured && (!primaryResult?.success || options?.enableCrossProviderValidation)) {
      secondaryResult = await this.backupProvider.fetchSpotPriceUSD();
    }

    // Record health for primary provider
    if (primaryResult) {
      await this.recordProviderHealth(this.primaryProvider.providerName, primaryResult, environment);
    }
    // Record health for secondary provider
    if (secondaryResult) {
      await this.recordProviderHealth(this.backupProvider.providerName, secondaryResult, environment);
    }

    // Determine candidate observation
    let candidateResult: ProviderFetchResult;
    let fallbackUsed = false;

    if (primaryResult?.success && primaryResult.spotPriceUSD) {
      candidateResult = primaryResult;
    } else if (secondaryResult?.success && secondaryResult.spotPriceUSD) {
      candidateResult = secondaryResult;
      fallbackUsed = true;
    } else {
      // Both providers failed or are unconfigured
      const errorMsg = primaryResult?.error || secondaryResult?.error || 'All gold price providers unconfigured or failed';
      await this.batchRepo.recordBatch({
        batchId,
        provider: 'NONE',
        market: countryCode,
        retrievedAt: ingestionTime,
        environment,
        isSimulated: false,
        status: 'PROVIDER_ERROR',
        recordCount: 0,
        errorMessage: errorMsg,
      });

      return {
        success: false,
        batchId,
        market: countryCode,
        status: 'UNAVAILABLE',
        ingestionTime,
        lastValidMarketObservation: this.lastKnownValidTick?.sourceTimestamp,
        recordCount: 0,
        error: errorMsg,
      };
    }

    // ─── 3. CROSS-PROVIDER DISCREPANCY AUDIT ─────────────────────────────────
    if (
      primaryResult?.success &&
      secondaryResult?.success &&
      primaryResult.spotPriceUSD &&
      secondaryResult.spotPriceUSD
    ) {
      const discrepancy = measureProviderDiscrepancy(
        this.primaryProvider.providerName,
        primaryResult.spotPriceUSD,
        this.backupProvider.providerName,
        secondaryResult.spotPriceUSD
      );

      if (!discrepancy.isAcceptable) {
        // Discrepancy > 3.5% (Material Disagreement)
        await this.anomalyRepo.saveEvent({
          provider: this.primaryProvider.providerName,
          eventType: 'ANOMALY_DISCORDANCE',
          severity: 'CRITICAL',
          action: 'FLAG_FOR_VERIFICATION',
          originalPriceUSD: primaryResult.spotPriceUSD,
          secondaryPriceUSD: secondaryResult.spotPriceUSD,
          changePercent: discrepancy.discrepancyPercent,
          secondaryDiffPercent: discrepancy.discrepancyPercent,
          sourceTimestamp: primaryResult.sourceTimestamp ?? ingestionTime,
          verificationStatus: 'MATERIAL_DISAGREEMENT',
          reasonAr: `تباين جوهري بين المزودين (${discrepancy.discrepancyPercent}%) يتجاوز هامش القبول المصرح به`,
          environment,
          isSimulated: false,
        });
      }
    }

    // ─── 4. VALIDATION PIPELINE (Steps 2-6) ──────────────────────────────────
    const rateToUSD = country.exchangeRate.officialPegRateToUSD ?? 3.75;
    const sourceTimestamp = candidateResult.sourceTimestamp ?? candidateResult.retrievalTimestamp;

    const validation = validateCandidateTick(
      {
        spotPriceUSD: candidateResult.spotPriceUSD,
        currency: 'USD',
        sourceTimestamp,
        retrievalTimestamp: candidateResult.retrievalTimestamp,
        usdToSarRate: rateToUSD,
        providerName: candidateResult.providerName,
      },
      this.lastKnownValidTick
    );

    if (!validation.isValid) {
      await this.batchRepo.recordBatch({
        batchId,
        provider: candidateResult.providerName,
        market: countryCode,
        sourceTimestamp,
        retrievedAt: ingestionTime,
        environment,
        isSimulated: false,
        status: 'VALIDATION_FAILED',
        recordCount: 0,
        errorMessage: `[${validation.code}] ${validation.errorMessage}`,
      });

      return {
        success: false,
        batchId,
        market: countryCode,
        status: 'PROVIDER_ERROR',
        acceptedProvider: candidateResult.providerName,
        sourceObservationTime: sourceTimestamp,
        ingestionTime,
        recordCount: 0,
        error: `Data validation failed: ${validation.errorMessage}`,
      };
    }

    // ─── 5. ANOMALY DETECTION (Step 7) ───────────────────────────────────────
    const anomalyReport = defaultAnomalyDetector.evaluateTick({
      candidatePriceUSD: validation.validatedSpotUSD!,
      candidateTimestamp: validation.sourceTimestampISO!,
      providerName: candidateResult.providerName,
      rawPayload: candidateResult.rawPayload,
      previousPriceUSD: this.lastKnownValidTick?.spotPriceUSD,
      previousTimestamp: this.lastKnownValidTick?.sourceTimestamp,
    });

    if (anomalyReport.isAnomaly) {
      await this.anomalyRepo.saveEvent({
        provider: candidateResult.providerName,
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

      if (anomalyReport.action === 'REJECT_SUSPICIOUS') {
        await this.batchRepo.recordBatch({
          batchId,
          provider: candidateResult.providerName,
          market: countryCode,
          sourceTimestamp: validation.sourceTimestampISO,
          retrievedAt: ingestionTime,
          environment,
          isSimulated: false,
          status: 'ANOMALY_REJECTED',
          recordCount: 0,
          errorMessage: anomalyReport.reasonAr,
        });

        return {
          success: false,
          batchId,
          market: countryCode,
          status: 'STALE',
          acceptedProvider: candidateResult.providerName,
          sourceObservationTime: validation.sourceTimestampISO,
          ingestionTime,
          lastValidMarketObservation: this.lastKnownValidTick?.sourceTimestamp,
          recordCount: 0,
          anomalyReport,
          error: `Tick rejected due to anomaly: ${anomalyReport.reasonAr}`,
        };
      }
    }

    // ─── 6. DERIVE FRESHNESS STATUS (Step 11) ────────────────────────────────
    const freshnessStatus = deriveDataFreshnessStatus({
      isSimulated: false,
      hasProviderError: false,
      hasValidData: true,
      sourceTimestamp: validation.sourceTimestampISO,
      isFallback: fallbackUsed,
    });

    // ─── 7. ENGINE CALCULATION (Step 8) ──────────────────────────────────────
    const calculatedPrices = calculateSaudiGoldPrices({
      spotPriceUSD: validation.validatedSpotUSD!,
      spotPriceCurrency: 'USD',
      usdToSarRate: rateToUSD,
      sourceProvider: candidateResult.providerName,
      sourceTimestamp: validation.sourceTimestampISO!,
      retrievalTimestamp: validation.retrievalTimestampISO!,
      dataStatus: freshnessStatus,
      isSimulated: false,
    });

    // ─── 8. PERSIST ACCEPTED OBSERVATIONS (Step 9 - Licensing Gated) ─────────
    const activeProvider = fallbackUsed ? this.backupProvider : this.primaryProvider;
    const allowsPermanentStorage =
      activeProvider.allowsPermanentStorage !== false &&
      candidateResult.providerName !== 'gold-api.com';
    const carats = [24, 22, 21, 18, 14] as const;

    if (allowsPermanentStorage) {
      // A. Snapshot Persistence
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
        sourceProvider: candidateResult.providerName,
        sourceTimestamp: validation.sourceTimestampISO!,
        retrievedAt: validation.retrievalTimestampISO!,
        validatedAt: ingestionTime,
        dataStatus: freshnessStatus,
        environment,
        isSimulated: false,
        validationMetadata: {
          anomalyDetected: anomalyReport.isAnomaly,
          anomalySeverity: anomalyReport.isAnomaly ? anomalyReport.status : 'NONE',
          isFallback: fallbackUsed,
        },
      });

      // B. Historical Granular Carat Persistence
      for (const carat of carats) {
        const caratData = calculatedPrices.carats[carat];
        await this.historyRepo.saveRecord({
          countryCode,
          carat,
          pricePerGram: caratData.displayPricePerGram,
          currency: calculatedPrices.currency,
          spotPriceUSD: validation.validatedSpotUSD!,
          exchangeRateToUSD: rateToUSD,
          provider: candidateResult.providerName,
          sourceTimestamp: validation.sourceTimestampISO!,
          retrievalTimestamp: validation.retrievalTimestampISO!,
          validationStatus: anomalyReport.isAnomaly ? 'ANOMALY_FLAGGED' : 'VALIDATED',
          environment,
          isSimulated: false,
        });
      }
    }

    // C. Ingestion Batch Persistence (operational audit metadata)
    await this.batchRepo.recordBatch({
      batchId,
      provider: candidateResult.providerName,
      market: countryCode,
      sourceTimestamp: validation.sourceTimestampISO,
      retrievedAt: ingestionTime,
      environment,
      isSimulated: false,
      status: 'SUCCESS',
      recordCount: allowsPermanentStorage ? carats.length : 0,
    });

    // ─── 9. UPDATE CACHE (Step 10 - ONLY AFTER ACCEPTANCE) ───────────────────
    const cacheKey = buildIsolatedCacheKey(environment, `gold:prices:${countryCode.toLowerCase()}`);
    await this.cache.set(cacheKey, calculatedPrices, 60);

    // Update internal tracker
    this.lastKnownValidTick = {
      spotPriceUSD: validation.validatedSpotUSD!,
      sourceTimestamp: validation.sourceTimestampISO!,
      retrievalTimestamp: validation.retrievalTimestampISO!,
      providerName: candidateResult.providerName,
    };
    this.lastSuccessfulUpdate = ingestionTime;

    return {
      success: true,
      batchId,
      market: countryCode,
      status: freshnessStatus,
      spotPriceUSD: validation.validatedSpotUSD,
      acceptedProvider: candidateResult.providerName,
      sourceObservationTime: validation.sourceTimestampISO,
      ingestionTime,
      lastValidMarketObservation: validation.sourceTimestampISO,
      recordCount: allowsPermanentStorage ? carats.length : 0,
      anomalyReport: anomalyReport.isAnomaly ? anomalyReport : undefined,
    };
  }

  private async recordProviderHealth(
    providerName: string,
    result: ProviderFetchResult,
    environment: DataEnvironment
  ): Promise<void> {
    try {
      await this.healthRepo.recordHealth({
        provider: providerName,
        status: result.success ? 'READY' : 'DEGRADED',
        isConfigured: true,
        isAvailable: result.success,
        lastSuccessfulRequestAt: result.success ? result.retrievalTimestamp : undefined,
        lastFailedRequestAt: !result.success ? result.retrievalTimestamp : undefined,
        consecutiveFailures: result.success ? 0 : 1,
        lastErrorCode: result.errorCode,
        lastLatencyMs: result.latencyMs,
        environment,
        checkedAt: new Date().toISOString(),
      });
    } catch {
      // Non-fatal
    }
  }

  getLastKnownValidTick(): LastKnownValidTick | undefined {
    return this.lastKnownValidTick;
  }

  getLastSuccessfulUpdate(): string | undefined {
    return this.lastSuccessfulUpdate;
  }
}

export const defaultLivePriceIngestionService = new LivePriceIngestionService();
