/**
 * GoldAPI.io Provider Client Skeleton (Phase 1 Foundation)
 * Reads API key strictly from server environment: process.env.GOLDAPI_KEY
 */

import { IGoldPriceProvider, ProviderFetchResult } from './types';

export class GoldAPIProvider implements IGoldPriceProvider {
  readonly providerName = 'GoldAPI.io';

  get isConfigured(): boolean {
    return Boolean(process.env.GOLDAPI_KEY && process.env.GOLDAPI_KEY.trim().length > 0);
  }

  async fetchSpotPriceUSD(): Promise<ProviderFetchResult> {
    const fetchedAt = new Date().toISOString();

    if (!this.isConfigured) {
      return {
        success: false,
        providerName: this.providerName,
        error: 'GOLDAPI_KEY is not configured in server environment variables',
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
