/**
 * Data Provider Contracts & Interfaces
 * Keeps all API keys strictly server-side and prepares for multi-provider fallback.
 */

import { RawSpotPrice } from '@/domain/pricing/types';

export interface ProviderFetchResult {
  success: boolean;
  spot?: RawSpotPrice;
  providerName: string;
  statusCode?: number;
  latencyMs?: number;
  error?: string;
  fetchedAt: string;
}

export interface IGoldPriceProvider {
  readonly providerName: string;
  readonly isConfigured: boolean;
  
  /**
   * Fetches latest XAU spot price in USD
   */
  fetchSpotPriceUSD(): Promise<ProviderFetchResult>;
}

export interface ProviderHealthStatus {
  providerName: string;
  isAvailable: boolean;
  lastCheckedAt: string;
  lastSuccessfulSync?: string;
  consecutiveFailures: number;
}
