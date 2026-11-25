/**
 * gold-api.com Provider Client Implementation (Phase 5.3.1)
 * Server-side client for https://api.gold-api.com/price/XAU
 *
 * Distinct from goldapi.io (GoldAPIProvider).
 *
 * Security & Reliability Guarantees:
 * - Credentials read strictly from process.env.GOLD_API_COM_API_KEY (or GOLD_API_COM_KEY)
 * - Sent via `x-api-key` header on server-side requests only
 * - API key is NEVER logged, returned in error messages, or exposed to clients
 * - Configurable AbortController request timeout (default 5000ms)
 * - Safe retry policy for transient network / 5xx errors (0 retries on 4xx / schema errors / timeouts)
 * - Strict Zod schema validation (goldApiComResponseSchema)
 * - Decimal-safe numeric conversion (roundHalfUp to 8 decimal places)
 * - Explicit symbol ('XAU') & currency ('USD') normalization (USD per troy ounce)
 * - ISO-8601 source timestamp validation (rejects unparseable or future timestamps > 120s)
 * - Historical Storage Licensing Gate: `allowsPermanentStorage = false` until written provider permission is obtained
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
import { goldApiComResponseSchema } from './schemas';
import { roundHalfUp, INTERNAL_CALCULATION_PRECISION } from '@/domain/pricing/decimal';

const GOLD_API_COM_XAU_ENDPOINT = 'https://api.gold-api.com/price/XAU';

/**
 * Redacts any sensitive key material or header values from error strings.
 */
export function redactProviderSecret(message: string, apiKey?: string): string {
  let sanitized = message;
  if (apiKey && apiKey.trim().length > 0) {
    sanitized = sanitized.split(apiKey.trim()).join('[REDACTED]');
  }
  sanitized = sanitized.replace(/x-api-key\s*[:=]\s*[^\s,;]+/gi, 'x-api-key=[REDACTED]');
  return sanitized;
}

export class GoldApiComProvider implements IGoldPriceProvider {
  readonly providerName = 'gold-api.com';
  /**
   * Licensing gate (Phase 5.3.0.5 / 5.3.1):
   * Permanent PostgreSQL historical storage is disabled until written provider
   * confirmation is obtained for DB persistence & post-cancellation retention.
   */
  readonly allowsPermanentStorage = false;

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
    const key = process.env.GOLD_API_COM_API_KEY || process.env.GOLD_API_COM_KEY;
    return typeof key === 'string' && key.trim().length > 0;
  }

  private getApiKey(): string | undefined {
    const key = process.env.GOLD_API_COM_API_KEY || process.env.GOLD_API_COM_KEY;
    return key?.trim();
  }

  async fetchSpotPriceUSD(options?: FetchOptions): Promise<ProviderFetchResult> {
    const retrievalTimestamp = new Date().toISOString();
    this.lastCheckedAt = retrievalTimestamp;
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const maxRetries = Math.min(Math.max(0, options?.retries ?? 1), 2);
    const retryDelayMs = options?.retryDelayMs ?? 200;

    if (!this.isConfigured) {
      const errMsg =
        'gold-api.com is not configured: GOLD_API_COM_API_KEY missing from environment variables';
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
        const response = await this.fetchFn(GOLD_API_COM_XAU_ENDPOINT, {
          method: 'GET',
          headers: {
            'x-api-key': apiKey,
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

          // Retry only transient 5xx server errors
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
            `Failed to parse JSON response: ${(err as Error).message}`,
            apiKey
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

        const parseResult = goldApiComResponseSchema.safeParse(jsonPayload);
        if (!parseResult.success) {
          this.consecutiveFailures++;
          const errMsg = redactProviderSecret(
            `Schema validation failed: ${parseResult.error.message}`,
            apiKey
          );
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

        // Symbol / Unit normalization check: must be XAU (Troy Ounce)
        const normalizedSymbol = validated.symbol.trim().toUpperCase();
        if (normalizedSymbol !== 'XAU' && normalizedSymbol !== 'GOLD') {
          this.consecutiveFailures++;
          const errMsg = `Unexpected symbol '${validated.symbol}'. Expected 'XAU'`;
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

        // Currency normalization check: must be USD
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

        // Source timestamp validation (ISO-8601 string in updatedAt)
        const sourceTimestampMs = Date.parse(validated.updatedAt);
        if (Number.isNaN(sourceTimestampMs)) {
          this.consecutiveFailures++;
          const errMsg = `Invalid source timestamp '${validated.updatedAt}'`;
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
            rawPayload: validated,
            errorCode: 'INVALID_RESPONSE',
            error: errMsg,
          };
        }

        // Decimal-safe numeric conversion (8-decimal internal precision)
        const spotPriceUSD = roundHalfUp(validated.price, INTERNAL_CALCULATION_PRECISION);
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
          rawPayload: {
            ...validated,
            normalizedUnit: 'troy_ounce',
            normalizedCurrency: 'USD',
            normalizedSymbol: 'XAU',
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
        const sanitizedError = redactProviderSecret(rawErrMsg, apiKey);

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
