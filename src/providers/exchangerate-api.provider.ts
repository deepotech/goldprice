/**
 * ExchangeRate-API Open Access Provider (Phase 5.3.3)
 * Endpoint: https://open.er-api.com/v6/latest/USD
 *
 * Usage & Licensing Conditions:
 * - Free Open Access tier requires no API key.
 * - Updates once every 24 hours (daily FX data, NOT real-time).
 * - Commercial use is permitted with mandatory visible attribution:
 *   Text: "Rates By Exchange Rate API"
 *   URL:  "https://www.exchangerate-api.com"
 * - Permanent historical database storage is NOT authorized on Open Access (`allowsPermanentStorage = false`).
 */

import {
  IFxProvider,
  FxRatesFetchResult,
  FxAttributionInfo,
  FxLicensingStatus,
} from './fx-types';
import {
  FetchOptions,
  HttpFetchFn,
  ProviderErrorCode,
  ProviderHealthState,
  ProviderHealthStatus,
} from './types';
import { exchangeRateApiOpenResponseSchema } from './schemas';
import { redactProviderSecret } from './gold-api-com.provider';
import { roundHalfUp, INTERNAL_CALCULATION_PRECISION } from '@/domain/pricing/decimal';

export const EXCHANGERATE_API_OPEN_ENDPOINT = 'https://open.er-api.com/v6/latest/USD';
export const EXCHANGERATE_API_ATTRIBUTION_TEXT = 'Rates By Exchange Rate API';
export const EXCHANGERATE_API_ATTRIBUTION_URL = 'https://www.exchangerate-api.com';

export class ExchangeRateApiProvider implements IFxProvider {
  readonly providerName = 'ExchangeRate-API (Open Access)';
  readonly allowsPermanentStorage = false as const;
  readonly licensingStatus: FxLicensingStatus = 'COMMERCIAL_WITH_ATTRIBUTION_NO_PERMANENT_STORAGE';
  readonly attribution: FxAttributionInfo = {
    required: true,
    text: EXCHANGERATE_API_ATTRIBUTION_TEXT,
    url: EXCHANGERATE_API_ATTRIBUTION_URL,
  };

  private readonly defaultTimeoutMs: number;
  private readonly fetchFn: HttpFetchFn;
  private consecutiveFailures = 0;
  private lastSuccessfulSync?: string;
  private lastCheckedAt = new Date().toISOString();
  private lastLatencyMs?: number;
  private lastError?: string;
  private lastErrorCode?: ProviderErrorCode;

  constructor(options?: { timeoutMs?: number; fetchFn?: HttpFetchFn }) {
    this.defaultTimeoutMs = options?.timeoutMs ?? 5000;
    this.fetchFn = options?.fetchFn ?? fetch;
  }

  get isConfigured(): boolean {
    return process.env.FX_PROVIDER_DISABLED !== 'true';
  }

  async fetchUsdRates(options?: FetchOptions): Promise<FxRatesFetchResult> {
    const retrievalTimestamp = new Date().toISOString();
    this.lastCheckedAt = retrievalTimestamp;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const maxRetries = Math.min(Math.max(0, options?.retries ?? 1), 2);
    const retryDelayMs = options?.retryDelayMs ?? 200;

    if (!this.isConfigured) {
      const errMsg = 'ExchangeRate-API Open Access provider is disabled by configuration';
      this.lastError = errMsg;
      this.lastErrorCode = 'NOT_CONFIGURED';
      return {
        success: false,
        providerName: this.providerName,
        retrievalTimestamp,
        errorCode: 'NOT_CONFIGURED',
        error: errMsg,
      };
    }

    let attempts = 0;
    let lastResult: FxRatesFetchResult | null = null;

    while (attempts <= maxRetries) {
      attempts++;
      const startTime = Date.now();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await this.fetchFn(EXCHANGERATE_API_OPEN_ENDPOINT, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        const latencyMs = Date.now() - startTime;
        this.lastLatencyMs = latencyMs;

        if (!response.ok) {
          if (response.status === 429) {
            this.consecutiveFailures++;
            const errMsg = 'Rate limit exceeded (HTTP 429)';
            this.lastError = errMsg;
            this.lastErrorCode = 'RATE_LIMITED';
            return {
              success: false,
              providerName: this.providerName,
              statusCode: 429,
              latencyMs,
              retrievalTimestamp,
              errorCode: 'RATE_LIMITED',
              error: errMsg,
            };
          }

          if (response.status === 401 || response.status === 403) {
            this.consecutiveFailures++;
            const errMsg = `Access denied with HTTP status ${response.status}`;
            this.lastError = errMsg;
            this.lastErrorCode = 'AUTH_FAILED';
            return {
              success: false,
              providerName: this.providerName,
              statusCode: response.status,
              latencyMs,
              retrievalTimestamp,
              errorCode: 'AUTH_FAILED',
              error: errMsg,
            };
          }

          const errMsg = `Provider returned HTTP error status ${response.status}`;
          lastResult = {
            success: false,
            providerName: this.providerName,
            statusCode: response.status,
            latencyMs,
            retrievalTimestamp,
            errorCode: 'UNAVAILABLE',
            error: errMsg,
          };

          if (response.status >= 500 && attempts <= maxRetries) {
            await new Promise((r) => setTimeout(r, retryDelayMs * attempts));
            continue;
          }

          this.consecutiveFailures++;
          this.lastError = errMsg;
          this.lastErrorCode = 'UNAVAILABLE';
          return lastResult;
        }

        let jsonPayload: unknown;
        try {
          jsonPayload = await response.json();
        } catch (err) {
          this.consecutiveFailures++;
          const errMsg = redactProviderSecret(
            `Failed to parse JSON response: ${(err as Error).message}`
          );
          this.lastError = errMsg;
          this.lastErrorCode = 'SCHEMA_ERROR';
          return {
            success: false,
            providerName: this.providerName,
            statusCode: response.status,
            latencyMs,
            retrievalTimestamp,
            errorCode: 'SCHEMA_ERROR',
            error: errMsg,
          };
        }

        const parseResult = exchangeRateApiOpenResponseSchema.safeParse(jsonPayload);
        if (!parseResult.success) {
          this.consecutiveFailures++;
          const errMsg = redactProviderSecret(
            `Schema validation failed: ${parseResult.error.message}`
          );
          this.lastError = errMsg;
          this.lastErrorCode = 'SCHEMA_ERROR';
          return {
            success: false,
            providerName: this.providerName,
            statusCode: response.status,
            latencyMs,
            retrievalTimestamp,
            errorCode: 'SCHEMA_ERROR',
            error: errMsg,
          };
        }

        const validated = parseResult.data;

        // Validate base currency is USD
        if (validated.base_code.trim().toUpperCase() !== 'USD') {
          this.consecutiveFailures++;
          const errMsg = `Base currency mismatch: expected 'USD', received '${validated.base_code}'`;
          this.lastError = errMsg;
          this.lastErrorCode = 'INVALID_RESPONSE';
          return {
            success: false,
            providerName: this.providerName,
            statusCode: 200,
            latencyMs,
            retrievalTimestamp,
            errorCode: 'INVALID_RESPONSE',
            error: errMsg,
          };
        }

        // Validate source timestamp (time_last_update_unix)
        const sourceMs = validated.time_last_update_unix * 1000;
        const sourceDate = new Date(sourceMs);
        if (Number.isNaN(sourceDate.getTime())) {
          this.consecutiveFailures++;
          const errMsg = `Invalid source timestamp epoch '${validated.time_last_update_unix}'`;
          this.lastError = errMsg;
          this.lastErrorCode = 'INVALID_RESPONSE';
          return {
            success: false,
            providerName: this.providerName,
            statusCode: 200,
            latencyMs,
            retrievalTimestamp,
            errorCode: 'INVALID_RESPONSE',
            error: errMsg,
          };
        }

        const nowMs = Date.now();
        if (sourceMs > nowMs + 120_000) {
          this.consecutiveFailures++;
          const errMsg = `Source timestamp is in the future (${Math.round((sourceMs - nowMs) / 1000)}s ahead of server clock)`;
          this.lastError = errMsg;
          this.lastErrorCode = 'INVALID_RESPONSE';
          return {
            success: false,
            providerName: this.providerName,
            statusCode: 200,
            latencyMs,
            retrievalTimestamp,
            errorCode: 'INVALID_RESPONSE',
            error: errMsg,
          };
        }

        // Normalize all rates with 8-decimal precision
        const normalizedRates: Record<string, number> = {};
        for (const [code, rate] of Object.entries(validated.rates)) {
          const upperCode = code.trim().toUpperCase();
          if (upperCode.length > 0 && Number.isFinite(rate) && rate > 0) {
            normalizedRates[upperCode] = roundHalfUp(rate, INTERNAL_CALCULATION_PRECISION);
          }
        }

        const nextUpdateTimestamp = validated.time_next_update_unix
          ? new Date(validated.time_next_update_unix * 1000).toISOString()
          : undefined;

        this.consecutiveFailures = 0;
        this.lastSuccessfulSync = retrievalTimestamp;
        this.lastError = undefined;
        this.lastErrorCode = undefined;

        return {
          success: true,
          providerName: this.providerName,
          retrievalTimestamp,
          latencyMs,
          statusCode: 200,
          data: {
            baseCurrency: 'USD',
            rates: normalizedRates,
            providerName: this.providerName,
            sourceTimestamp: sourceDate.toISOString(),
            nextUpdateTimestamp,
            retrievalTimestamp,
            allowsPermanentStorage: false,
            licensingStatus: this.licensingStatus,
            attribution: this.attribution,
          },
        };
      } catch (err: unknown) {
        clearTimeout(timeoutId);
        const latencyMs = Date.now() - startTime;
        const isAbort = (err as Error)?.name === 'AbortError' || controller.signal.aborted;
        const errorCode: ProviderErrorCode = isAbort ? 'TIMEOUT' : 'NETWORK_ERROR';
        const rawErrMsg = isAbort
          ? `Request timed out after ${timeoutMs}ms`
          : `Network connection failed: ${(err as Error)?.message || 'Unknown network error'}`;
        const sanitizedError = redactProviderSecret(rawErrMsg);

        lastResult = {
          success: false,
          providerName: this.providerName,
          latencyMs,
          retrievalTimestamp,
          errorCode,
          error: sanitizedError,
        };

        if (attempts <= maxRetries && !isAbort) {
          await new Promise((r) => setTimeout(r, retryDelayMs * attempts));
          continue;
        }

        this.consecutiveFailures++;
        this.lastError = sanitizedError;
        this.lastErrorCode = errorCode;
        return lastResult;
      }
    }

    this.consecutiveFailures++;
    this.lastError = lastResult?.error || 'All request attempts failed';
    this.lastErrorCode = lastResult?.errorCode || 'UNAVAILABLE';
    return lastResult!;
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    let healthState: ProviderHealthState = 'HEALTHY';

    if (!this.isConfigured) {
      healthState = 'NOT_CONFIGURED';
    } else if (this.consecutiveFailures >= 3) {
      if (this.lastErrorCode === 'RATE_LIMITED') {
        healthState = 'RATE_LIMITED';
      } else if (this.lastErrorCode === 'SCHEMA_ERROR' || this.lastErrorCode === 'INVALID_RESPONSE') {
        healthState = 'INVALID_RESPONSE';
      } else {
        healthState = 'UNAVAILABLE';
      }
    } else if (this.consecutiveFailures > 0) {
      healthState = 'DEGRADED';
    }

    return {
      providerName: this.providerName,
      isConfigured: this.isConfigured,
      isAvailable: this.isConfigured && this.consecutiveFailures < 3,
      healthState,
      lastCheckedAt: this.lastCheckedAt,
      lastSuccessfulSync: this.lastSuccessfulSync,
      consecutiveFailures: this.consecutiveFailures,
      lastLatencyMs: this.lastLatencyMs,
      lastError: this.lastError,
    };
  }
}
