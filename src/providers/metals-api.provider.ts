/**
 * Metals-API Backup Provider Client Skeleton (Phase 1 Foundation)
 * Reads API key strictly from server environment: process.env.METALS_API_KEY
 */

import { IGoldPriceProvider, ProviderFetchResult } from './types';

export class MetalsAPIProvider implements IGoldPriceProvider {
  readonly providerName = 'Metals-API';

  get isConfigured(): boolean {
    return Boolean(process.env.METALS_API_KEY && process.env.METALS_API_KEY.trim().length > 0);
  }

  async fetchSpotPriceUSD(): Promise<ProviderFetchResult> {
    const fetchedAt = new Date().toISOString();

    if (!this.isConfigured) {
      return {
        success: false,
        providerName: this.providerName,
        error: 'METALS_API_KEY is not configured in server environment variables',
        fetchedAt,
      };
    }

    // Production network integration deferred to Phase 2
    return {
      success: false,
      providerName: this.providerName,
      error: 'PRODUCTION_INTEGRATION_DEFERRED_TO_PHASE_2',
      fetchedAt,
    };
  }
}
