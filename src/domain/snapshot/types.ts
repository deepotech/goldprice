import { SupportedCountryCode } from '@/config/countries.config';
import { DataEnvironment } from '@/domain/environment/types';
import { DataFreshnessStatus } from '@/domain/pricing/types';

export interface PersistedPriceSnapshot {
  id: string;
  market: SupportedCountryCode;
  currency: string;
  spotPriceUSD: number;
  usdToCurrencyRate: number;
  price24K: number;
  price22K: number;
  price21K: number;
  price18K: number;
  price14K: number;
  priceOunceLocal: number;
  sourceProvider: string;
  sourceTimestamp: string;
  retrievedAt: string;
  validatedAt: string;
  dataStatus: DataFreshnessStatus;
  environment: DataEnvironment;
  isSimulated: boolean;
  validationMetadata?: Record<string, unknown>;
  createdAt: string;
}

export interface NewPriceSnapshot {
  market: SupportedCountryCode;
  currency: string;
  spotPriceUSD: number;
  usdToCurrencyRate: number;
  price24K: number;
  price22K: number;
  price21K: number;
  price18K: number;
  price14K: number;
  priceOunceLocal: number;
  sourceProvider: string;
  sourceTimestamp: string;
  retrievedAt: string;
  validatedAt: string;
  dataStatus: DataFreshnessStatus;
  environment?: DataEnvironment;
  isSimulated?: boolean;
  validationMetadata?: Record<string, unknown>;
}

export interface SnapshotQueryOptions {
  market: SupportedCountryCode;
  environment?: DataEnvironment;
  includeSimulated?: boolean;
  limit?: number;
}

export interface IPriceSnapshotRepository {
  saveSnapshot(snapshot: NewPriceSnapshot): Promise<PersistedPriceSnapshot>;
  getLatestSnapshot(
    market: SupportedCountryCode,
    environment?: DataEnvironment,
    includeSimulated?: boolean
  ): Promise<PersistedPriceSnapshot | null>;
  getSnapshots(options: SnapshotQueryOptions): Promise<PersistedPriceSnapshot[]>;
  clear(): Promise<void>;
}
