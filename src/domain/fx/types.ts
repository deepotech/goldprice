/**
 * FX Domain Types & Metadata Contracts (Phase 5.3.3)
 */

import { DataFreshnessStatus } from '@/domain/pricing/types';
import { DataEnvironment } from '@/domain/environment/types';
import { FxAttributionInfo, FxLicensingStatus } from '@/providers/fx-types';

export type FxConversionMethod =
  | 'PROVIDER_OBSERVED'
  | 'CONFIGURED_PEG_FALLBACK'
  | 'SIMULATED_FIXTURE'
  | 'UNAVAILABLE';

export interface FxRateMetadata {
  fxProvider: string;
  fxBaseCurrency: 'USD';
  fxTargetCurrency: string;
  fxRate: number;
  fxSourceTimestamp: string;
  fxNextUpdateTimestamp?: string;
  fxRetrievalTimestamp: string;
  fxFreshnessStatus: DataFreshnessStatus;
  fxConversionMethod: FxConversionMethod;
  fxCached: boolean;
  fxIsStale: boolean;
  fxAllowsPermanentStorage: false;
  fxLicensingStatus: FxLicensingStatus | 'CONFIGURED_REFERENCE' | 'SIMULATED';
  fxAttribution: FxAttributionInfo;
}

export interface FxRateResolution {
  success: boolean;
  targetCurrency: string;
  rate?: number;
  freshnessStatus: DataFreshnessStatus;
  conversionMethod: FxConversionMethod;
  cached: boolean;
  isStale: boolean;
  metadata?: FxRateMetadata;
  errorCode?: 'UNSUPPORTED_CURRENCY' | 'FX_PROVIDER_UNAVAILABLE' | 'INVALID_CURRENCY_CODE';
  error?: string;
}

export interface GetFxRateOptions {
  environment?: DataEnvironment;
  bypassCache?: boolean;
  allowPegFallback?: boolean;
  pegFallback?: {
    rate: number;
    sourceName: string;
  };
}
