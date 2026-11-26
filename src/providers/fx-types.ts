/**
 * FX Provider Contracts & Normalized Internal FX Rate Model (Phase 5.3.3)
 */

import { FetchOptions, ProviderErrorCode, ProviderHealthStatus } from './types';

export type FxLicensingStatus =
  | 'COMMERCIAL_WITH_ATTRIBUTION_NO_PERMANENT_STORAGE'
  | 'UNVERIFIED_DISABLED';

export interface FxAttributionInfo {
  required: boolean;
  text?: string;
  url?: string;
}

export interface NormalizedFxRates {
  baseCurrency: 'USD';
  rates: Record<string, number>;
  providerName: string;
  sourceTimestamp: string;
  nextUpdateTimestamp?: string;
  retrievalTimestamp: string;
  allowsPermanentStorage: false;
  licensingStatus: FxLicensingStatus;
  attribution: FxAttributionInfo;
}

export interface FxRatesFetchResult {
  success: boolean;
  providerName: string;
  data?: NormalizedFxRates;
  retrievalTimestamp: string;
  latencyMs?: number;
  statusCode?: number;
  error?: string;
  errorCode?: ProviderErrorCode;
}

export interface IFxProvider {
  readonly providerName: string;
  readonly isConfigured: boolean;
  /**
   * Permanent PostgreSQL storage is prohibited/disabled unless explicitly licensed.
   */
  readonly allowsPermanentStorage: false;
  readonly licensingStatus: FxLicensingStatus;
  readonly attribution: FxAttributionInfo;

  fetchUsdRates(options?: FetchOptions): Promise<FxRatesFetchResult>;
  checkHealth(): Promise<ProviderHealthStatus>;
}
