/**
 * GoldAPI.io Provider Client Implementation (Task 3)
 * Server-side client for GoldAPI.io precious metals feed.
 *
 * Security & Reliability Guarantees:
 * - Credentials read strictly from process.env.GOLDAPI_KEY
 * - No credentials logged or returned in error details
 * - Configurable AbortController request timeout (default 5000ms)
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

  constructor(options?: { timeoutMs?: number; fetchFn?: HttpFetchFn }) {
    this.defaultTimeoutMs = options?.timeoutMs ?? 5000;
    this.fetchFn = options?.fetchFn ?? fetch;
  }

  get isConfigured(): boolean {
    const key = process.env.GOLDAPI_KEY;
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
        error: 'GoldAPI.io is not configured: GOLDAPI_KEY missing from environment variables',
      };
    }

    const apiKey = process.env.GOLDAPI_KEY!.trim();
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

      const parseResult = goldApiResponseSchema.safeParse(jsonPayload);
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

      const validated = parseResult.data;
      const sourceTimestamp = new Date(validated.timestamp * 1000).toISOString();

      // Successful tick
      this.consecutiveFailures = 0;
      this.lastSuccessfulSync = retrievalTimestamp;
      this.lastError = undefined;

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
