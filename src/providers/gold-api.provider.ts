/**
 * GoldAPI.io Provider Client Implementation (Phase 5 Production Readiness)
 * Server-side client for GoldAPI.io precious metals feed.
 *
 * Security & Reliability Guarantees:
 * - Credentials read strictly from process.env.GOLDAPI_API_KEY or process.env.GOLDAPI_KEY
 * - No credentials logged or returned in error details or error URLs
 * - Configurable AbortController request timeout (default 5000ms)
 * - Safe retry policy for transient network / 5xx errors (0 retries on 401/403/429/schema errors)
 * - Strict Zod schema validation
 * - Metal & Currency validation (XAU & USD)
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
import { goldApiResponseSchema } from './schemas';

export class GoldAPIProvider implements IGoldPriceProvider {
  readonly providerName = 'GoldAPI.io';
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
    const key = process.env.GOLDAPI_API_KEY || process.env.GOLDAPI_KEY;
    return typeof key === 'string' && key.trim().length > 0;
  }

  private getApiKey(): string | undefined {
    const key = process.env.GOLDAPI_API_KEY || process.env.GOLDAPI_KEY;
    return key?.trim();
  }

  async fetchSpotPriceUSD(options?: FetchOptions): Promise<ProviderFetchResult> {
    const retrievalTimestamp = new Date().toISOString();
    this.lastCheckedAt = retrievalTimestamp;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const maxRetries = Math.min(Math.max(0, options?.retries ?? 1), 2);
    const retryDelayMs = options?.retryDelayMs ?? 200;

    if (!this.isConfigured) {
      const errMsg = 'GoldAPI.io is not configured: GOLDAPI_API_KEY / GOLDAPI_KEY missing from environment variables';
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

    while (attempts <= maxRetries) {
      attempts++;
      const startTime = Date.now();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await this.fetchFn('https://www.goldapi.io/api/XAU/USD', {
          method: 'GET',
          headers: {
            'x-access-token': apiKey,
            'Content-Type': 'application/json',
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

          // Transient server error (5xx)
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

          // Only retry 5xx server errors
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

        const parseResult = goldApiResponseSchema.safeParse(jsonPayload);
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

        const validated = parseResult.data;

        // Metal and Currency explicit integrity validation
        const normalizedMetal = validated.metal.trim().toUpperCase();
        if (normalizedMetal !== 'XAU' && normalizedMetal !== 'GOLD') {
          this.consecutiveFailures++;
          const errMsg = `Unexpected metal instrument '${validated.metal}'. Expected 'XAU' or 'GOLD'`;
          this.lastError = errMsg;
          this.lastErrorCode = 'INVALID_RESPONSE';
          return {
            success: false,
            providerName: this.providerName,
            statusCode: 200,
            latencyMs,
            retrievalTimestamp,
            rawPayload: validated,
            errorCode: 'INVALID_RESPONSE',
            error: errMsg,
          };
        }

        const normalizedCurrency = validated.currency.trim().toUpperCase();
        if (normalizedCurrency !== 'USD') {
          this.consecutiveFailures++;
          const errMsg = `Currency mismatch: expected 'USD', received '${validated.currency}'`;
          this.lastError = errMsg;
          this.lastErrorCode = 'INVALID_RESPONSE';
          return {
            success: false,
            providerName: this.providerName,
            statusCode: 200,
            latencyMs,
            retrievalTimestamp,
            rawPayload: validated,
            errorCode: 'INVALID_RESPONSE',
            error: errMsg,
          };
        }

        // Timestamp validation: must be reasonable epoch seconds
        const sourceTimestampMs = validated.timestamp * 1000;
        const nowMs = Date.now();
        // Allow up to 120s server clock drift into the future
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
            rawPayload: validated,
            errorCode: 'INVALID_RESPONSE',
            error: errMsg,
          };
        }

        const sourceTimestamp = new Date(sourceTimestampMs).toISOString();

        // Successful tick
        this.consecutiveFailures = 0;
        this.lastSuccessfulSync = retrievalTimestamp;
        this.lastError = undefined;
        this.lastErrorCode = undefined;

        return {
          success: true,
          providerName: this.providerName,
          spotPriceUSD: validated.price,
          sourceTimestamp,
          retrievalTimestamp,
          latencyMs,
          statusCode: 200,
          rawPayload: validated,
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
