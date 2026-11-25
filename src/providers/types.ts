/**
 * Data Provider Contracts & Interfaces (Task 3)
 * Enforces unified provider abstraction, server-side isolation,
 * credential security, and robust error classification.
 */

export type ProviderErrorCode =
  | 'NOT_CONFIGURED'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'AUTH_FAILED'
  | 'SCHEMA_ERROR'
  | 'INVALID_RESPONSE'
  | 'NETWORK_ERROR'
  | 'UNAVAILABLE';

export type ProviderHealthState =
  | 'HEALTHY'
  | 'DEGRADED'
  | 'UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'AUTHENTICATION_FAILED'
  | 'INVALID_RESPONSE'
  | 'NOT_CONFIGURED';

export interface ProviderFetchResult {
  success: boolean;
  providerName: string;
  spotPriceUSD?: number;
  spotPriceSAR?: number;
  sourceTimestamp?: string;
  retrievalTimestamp: string;
  latencyMs?: number;
  statusCode?: number;
  rawPayload?: unknown;
  error?: string;
  errorCode?: ProviderErrorCode;
}

export interface ProviderHealthStatus {
  providerName: string;
  isConfigured: boolean;
  isAvailable: boolean;
  healthState?: ProviderHealthState;
  lastCheckedAt: string;
  lastSuccessfulSync?: string;
  consecutiveFailures: number;
  lastLatencyMs?: number;
  lastError?: string;
}

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
}

export type HttpFetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface IGoldPriceProvider {
  readonly providerName: string;
  readonly isConfigured: boolean;
  /**
   * Indicates whether persistent PostgreSQL historical storage is legally
   * permitted for observations from this provider. Defaults to true if omitted.
   */
  readonly allowsPermanentStorage?: boolean;

  /**
   * Fetches the latest spot price in USD
   */
  fetchSpotPriceUSD(options?: FetchOptions): Promise<ProviderFetchResult>;

  /**
   * Checks provider operational health and connectivity status
   */
  checkHealth(): Promise<ProviderHealthStatus>;
}
