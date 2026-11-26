/**
 * Frankfurter FX Provider — Evaluated & Disabled (Phase 5.3.3)
 *
 * Licensing Gate:
 * - Frankfurter's source code is MIT-licensed, but the underlying exchange-rate
 *   data is aggregated from 100+ central banks and public institutions.
 * - Commercial data-use rights for each individual central-bank feed have NOT been
 *   verified; therefore this provider remains DISABLED (`isConfigured = false`)
 *   and is NEVER automatically activated as a fallback.
 */

import { IFxProvider, FxRatesFetchResult, FxAttributionInfo, FxLicensingStatus } from './fx-types';
import { FetchOptions, ProviderHealthStatus } from './types';

export class FrankfurterFxProvider implements IFxProvider {
  readonly providerName = 'Frankfurter (Disabled)';
  readonly isConfigured = false;
  readonly allowsPermanentStorage = false as const;
  readonly licensingStatus: FxLicensingStatus = 'UNVERIFIED_DISABLED';
  readonly attribution: FxAttributionInfo = {
    required: false,
  };

  async fetchUsdRates(_options?: FetchOptions): Promise<FxRatesFetchResult> {
    return {
      success: false,
      providerName: this.providerName,
      retrievalTimestamp: new Date().toISOString(),
      errorCode: 'NOT_CONFIGURED',
      error:
        'Frankfurter FX provider is disabled pending commercial central-bank data licensing verification.',
    };
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    return {
      providerName: this.providerName,
      isConfigured: false,
      isAvailable: false,
      healthState: 'NOT_CONFIGURED',
      lastCheckedAt: new Date().toISOString(),
      consecutiveFailures: 0,
      lastError:
        'Disabled: underlying central-bank data licensing for commercial use is unverified.',
    };
  }
}
