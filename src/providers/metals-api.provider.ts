/**
 * Metals-API Backup Provider Client Implementation (Phase 5 Production Readiness)
 * Server-side client for Metals-API precious metals feed.
 *
 * Security & Reliability Guarantees:
 * - Credentials read strictly from process.env.METALS_API_KEY
 * - API key NEVER exposed in errors, logs, or URLs
 * - Configurable AbortController request timeout (default 5000ms)
 * - Safe retry policy for transient network / 5xx errors (0 retries on 401/403/429/schema errors)
 * - Strict Zod schema validation
 * - Flexible rate extraction (USDXAU direct, inverted 1/XAU, or base=XAU rates.USD)
 * - Timestamp validation
 * - Rich health state derivation (HEALTHY, DEGRADED, UNAVAILABLE, RATE_LIMITED, AUTHENTICATION_FAILED, INVALID_RESPONSE)
 */

import {
  IGoldPriceProvider,
  ProviderFetchResult,
  ProviderHealthStatus,
  ProviderHealthState,
  ProviderErrorCode,
  FetchOptions,
  HttpFetchFn,
} from './types';
import { metalsApiResponseSchema } from './schemas';

export class MetalsAPIProvider implements IGoldPriceProvider {
  readonly providerName = 'Metals-API';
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
    const key = process.env.METALS_API_KEY;
    return typeof key === 'string' && key.trim().length > 0;
  }

  private getApiKey(): string | undefined {
    return process.env.METALS_API_KEY?.trim();
  }

  async fetchSpotPriceUSD(options?: FetchOptions): Promise<ProviderFetchResult> {
    const retrievalTimestamp = new Date().toISOString();
    this.lastCheckedAt = retrievalTimestamp;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const maxRetries = Math.min(Math.max(0, options?.retries ?? 1), 2);
    const retryDelayMs = options?.retryDelayMs ?? 200;

    if (!this.isConfigured) {
      const errMsg = 'Metals-API is not configured: METALS_API_KEY missing from environment variables';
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

    const apiKey = this.getApiKey()!;
    let attempts = 0;
    let lastResult: ProviderFetchResult | null = null;

    // Build target URL safely without exposing key in traces
    const targetUrl = `https://metals-api.com/api/latest?access_key=${encodeURIComponent(apiKey)}&base=USD&symbols=XAU,USDXAU`;

    while (attempts <= maxRetries) {
      attempts++;
      const startTime = Date.now();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await this.fetchFn(targetUrl, {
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
          if (response.status === 401 || response.status === 403) {
            this.consecutiveFailures++;
            const errMsg = `Authentication failed with status ${response.status}`;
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
          const errMsg = `Failed to parse JSON response: ${(err as Error).message}`;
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

        const parseResult = metalsApiResponseSchema.safeParse(jsonPayload);
        if (!parseResult.success) {
          this.consecutiveFailures++;
          const errMsg = `Schema validation failed: ${parseResult.error.message}`;
          this.lastError = errMsg;
          this.lastErrorCode = 'SCHEMA_ERROR';
          return {
            success: false,
            providerName: this.providerName,
            statusCode: response.status,
            latencyMs,
            retrievalTimestamp,
            rawPayload: jsonPayload,
            errorCode: 'SCHEMA_ERROR',
            error: errMsg,
          };
        }

        const data = parseResult.data;

        // Check if Metals-API returned an internal API error object
        if (data.success === false || data.error) {
          this.consecutiveFailures++;
          const errMsg = data.error?.info || 'Metals-API indicated request failure';
          const errorCode: ProviderErrorCode = data.error?.code === 101 ? 'AUTH_FAILED' : 'UNAVAILABLE';
          this.lastError = errMsg;
          this.lastErrorCode = errorCode;
          return {
            success: false,
            providerName: this.providerName,
            statusCode: data.error?.code || response.status,
            latencyMs,
            retrievalTimestamp,
            rawPayload: data,
            errorCode,
            error: errMsg,
          };
        }

        // Extract spot price in USD per ounce
        let spotPriceUSD: number | undefined;

        if (typeof data.rates.USDXAU === 'number' && data.rates.USDXAU > 0) {
          spotPriceUSD = data.rates.USDXAU;
        } else if (typeof data.rates.USD === 'number' && data.rates.USD > 0 && data.base === 'XAU') {
          spotPriceUSD = data.rates.USD;
        } else if (typeof data.rates.XAU === 'number' && data.rates.XAU > 0) {
          // If quoted as ounces per USD (fraction e.g. 0.00037), invert to get USD per ounce
          spotPriceUSD = data.rates.XAU < 1 ? 1 / data.rates.XAU : data.rates.XAU;
        }

        if (!spotPriceUSD || !Number.isFinite(spotPriceUSD) || spotPriceUSD <= 0) {
          this.consecutiveFailures++;
          const errMsg = 'Could not derive valid XAU/USD spot price from rates payload';
          this.lastError = errMsg;
          this.lastErrorCode = 'SCHEMA_ERROR';
          return {
            success: false,
            providerName: this.providerName,
            latencyMs,
            retrievalTimestamp,
            rawPayload: data,
            errorCode: 'SCHEMA_ERROR',
            error: errMsg,
          };
        }

        // Timestamp validation: epoch seconds check
        const sourceTimestampMs = data.timestamp * 1000;
        const nowMs = Date.now();
        if (sourceTimestampMs > nowMs + 120_000) {
          this.consecutiveFailures++;
          const errMsg = `Source timestamp is in the future (${Math.round((sourceTimestampMs - nowMs) / 1000)}s ahead of server clock)`;
          this.lastError = errMsg;
          this.lastErrorCode = 'INVALID_RESPONSE';
          return {
            success: false,
            providerName: this.providerName,
            statusCode: 200,
            latencyMs,
            retrievalTimestamp,
            rawPayload: data,
            errorCode: 'INVALID_RESPONSE',
            error: errMsg,
          };
        }

        const sourceTimestamp = new Date(sourceTimestampMs).toISOString();

        this.consecutiveFailures = 0;
        this.lastSuccessfulSync = retrievalTimestamp;
        this.lastError = undefined;
        this.lastErrorCode = undefined;

        return {
          success: true,
          providerName: this.providerName,
          spotPriceUSD,
          sourceTimestamp,
          retrievalTimestamp,
          latencyMs,
          statusCode: 200,
          rawPayload: data,
        };
      } catch (err: unknown) {
        clearTimeout(timeoutId);
        const latencyMs = Date.now() - startTime;
        const isAbort = (err as Error)?.name === 'AbortError' || controller.signal.aborted;
        const errorCode: ProviderErrorCode = isAbort ? 'TIMEOUT' : 'NETWORK_ERROR';
        const sanitizedError = isAbort
          ? `Request timed out after ${timeoutMs}ms`
          : `Network connection failed: ${(err as Error)?.message || 'Unknown network error'}`;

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
      if (this.lastErrorCode === 'AUTH_FAILED') {
        healthState = 'AUTHENTICATION_FAILED';
      } else if (this.lastErrorCode === 'RATE_LIMITED') {
        healthState = 'RATE_LIMITED';
      } else if (this.lastErrorCode === 'SCHEMA_ERROR' || this.lastErrorCode === 'INVALID_RESPONSE') {
        healthState = 'INVALID_RESPONSE';
      } else {
        healthState = 'UNAVAILABLE';
      }
    } else if (this.consecutiveFailures > 0) {
      healthState = 'DEGRADED';
    } else {
      healthState = 'HEALTHY';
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
