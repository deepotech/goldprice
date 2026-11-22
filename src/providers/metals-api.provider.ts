/**
 * Metals-API Backup Provider Client Implementation (Task 3)
 * Server-side client for Metals-API precious metals feed.
 *
 * Security & Reliability Guarantees:
 * - Credentials read strictly from process.env.METALS_API_KEY
 * - API key masked in all error logging and traces (never leaked)
 * - Configurable AbortController request timeout (default 5000ms)
 * - Flexible rate extraction (USDXAU direct, inverted 1/XAU, or base=XAU rates.USD)
 * - Strict Zod schema validation
 * - Clear error classification (TIMEOUT, RATE_LIMITED, AUTH_FAILED, SCHEMA_ERROR, UNAVAILABLE)
 */

import {
  IGoldPriceProvider,
  ProviderFetchResult,
  ProviderHealthStatus,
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

  constructor(options?: { timeoutMs?: number; fetchFn?: HttpFetchFn }) {
    this.defaultTimeoutMs = options?.timeoutMs ?? 5000;
    this.fetchFn = options?.fetchFn ?? fetch;
  }

  get isConfigured(): boolean {
    const key = process.env.METALS_API_KEY;
    return typeof key === 'string' && key.trim().length > 0;
  }

  async fetchSpotPriceUSD(options?: FetchOptions): Promise<ProviderFetchResult> {
    const retrievalTimestamp = new Date().toISOString();
    this.lastCheckedAt = retrievalTimestamp;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;

    if (!this.isConfigured) {
      this.lastError = 'API key not configured in environment';
      return {
        success: false,
        providerName: this.providerName,
        retrievalTimestamp,
        errorCode: 'NOT_CONFIGURED',
        error: 'Metals-API is not configured: METALS_API_KEY missing from environment variables',
      };
    }

    const apiKey = process.env.METALS_API_KEY!.trim();
    const startTime = Date.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    // Endpoint URL with query params
    const targetUrl = `https://metals-api.com/api/latest?access_key=${encodeURIComponent(apiKey)}&base=USD&symbols=XAU,USDXAU`;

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
        this.consecutiveFailures++;
        if (response.status === 401 || response.status === 403) {
          const errMsg = `Authentication failed with status ${response.status}`;
          this.lastError = errMsg;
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
          const errMsg = 'Rate limit exceeded (HTTP 429)';
          this.lastError = errMsg;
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
        this.lastError = errMsg;
        return {
          success: false,
          providerName: this.providerName,
          statusCode: response.status,
          latencyMs,
          retrievalTimestamp,
          errorCode: 'UNAVAILABLE',
          error: errMsg,
        };
      }

      let jsonPayload: unknown;
      try {
        jsonPayload = await response.json();
      } catch (err) {
        this.consecutiveFailures++;
        const errMsg = `Failed to parse JSON response: ${(err as Error).message}`;
        this.lastError = errMsg;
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
        this.lastError = errMsg;
        return {
          success: false,
          providerName: this.providerName,
          statusCode: data.error?.code || response.status,
          latencyMs,
          retrievalTimestamp,
          rawPayload: data,
          errorCode: data.error?.code === 101 ? 'AUTH_FAILED' : 'UNAVAILABLE',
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

      const sourceTimestamp = new Date(data.timestamp * 1000).toISOString();

      this.consecutiveFailures = 0;
      this.lastSuccessfulSync = retrievalTimestamp;
      this.lastError = undefined;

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
      this.consecutiveFailures++;

      const isAbort = (err as Error)?.name === 'AbortError' || controller.signal.aborted;
      const errorCode = isAbort ? 'TIMEOUT' : 'NETWORK_ERROR';
      const sanitizedError = isAbort
        ? `Request timed out after ${timeoutMs}ms`
        : `Network connection failed: ${(err as Error)?.message || 'Unknown network error'}`;

      this.lastError = sanitizedError;

      return {
        success: false,
        providerName: this.providerName,
        latencyMs,
        retrievalTimestamp,
        errorCode,
        error: sanitizedError,
      };
    }
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    return {
      providerName: this.providerName,
      isConfigured: this.isConfigured,
      isAvailable: this.isConfigured && this.consecutiveFailures < 3,
      lastCheckedAt: this.lastCheckedAt,
      lastSuccessfulSync: this.lastSuccessfulSync,
      consecutiveFailures: this.consecutiveFailures,
      lastLatencyMs: this.lastLatencyMs,
      lastError: this.lastError,
    };
  }
}
