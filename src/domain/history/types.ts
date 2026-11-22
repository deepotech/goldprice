/**
 * Price History Domain Contracts (Task 7)
 * Defines the persistence schema for historical price observations
 * with strict isolation between simulated and production data.
 */

import { SupportedCarat, SupportedCountryCode } from '@/config/countries.config';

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
  isSimulated: boolean;
  metadata?: Record<string, unknown>;
}

export interface HistoryQueryOptions {
  countryCode: SupportedCountryCode;
  carat?: SupportedCarat;
  limit?: number;
  includeSimulated?: boolean; // Default must always be FALSE
  sinceTimestamp?: string;
}

export interface IPriceHistoryRepository {
  saveRecord(record: Omit<PriceHistoryRecord, 'id'>): Promise<PriceHistoryRecord>;
  saveBatch(records: Array<Omit<PriceHistoryRecord, 'id'>>): Promise<PriceHistoryRecord[]>;
  getHistory(options: HistoryQueryOptions): Promise<PriceHistoryRecord[]>;
  getRecordCount(isSimulated?: boolean): Promise<number>;
  clear(): Promise<void>;
}
