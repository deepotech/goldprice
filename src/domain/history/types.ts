/**
 * Price History Domain Contracts (Task 7)
 * Defines the persistence schema for historical price observations
 * with strict isolation between simulated and production data.
 */

import { SupportedCarat, SupportedCountryCode } from '@/config/countries.config';
import { DataEnvironment } from '@/domain/environment/types';

export type HistoricalValidationStatus =
  | 'VALIDATED'
  | 'ANOMALY_FLAGGED'
  | 'REJECTED';

export interface PriceHistoryRecord {
  id: string;
  countryCode: SupportedCountryCode;
  carat: SupportedCarat;
  pricePerGram: number;
  currency: string;
  spotPriceUSD: number;
  exchangeRateToUSD: number;
  provider: string;
  sourceTimestamp: string;
  retrievalTimestamp: string;
  validationStatus: HistoricalValidationStatus;
  environment?: DataEnvironment;
  isSimulated: boolean;
  metadata?: Record<string, unknown>;
}

export type NewPriceHistoryRecord = Omit<PriceHistoryRecord, 'id' | 'environment'> & {
  environment?: DataEnvironment;
};

export interface HistoryQueryOptions {
  countryCode: SupportedCountryCode;
  carat?: SupportedCarat;
  limit?: number;
  offset?: number;
  includeSimulated?: boolean; // Default must always be FALSE
  sinceTimestamp?: string;
  untilTimestamp?: string;
  environment?: DataEnvironment;
}

export interface IPriceHistoryRepository {
  saveRecord(record: NewPriceHistoryRecord): Promise<PriceHistoryRecord>;
  saveBatch(records: Array<NewPriceHistoryRecord>): Promise<PriceHistoryRecord[]>;
  getHistory(options: HistoryQueryOptions): Promise<PriceHistoryRecord[]>;
  getRecordCount(isSimulated?: boolean, environment?: DataEnvironment): Promise<number>;
  clear(): Promise<void>;
}
