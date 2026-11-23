import { SupportedCountryCode } from '@/config/countries.config';
import { DataEnvironment } from '@/domain/environment/types';

export type IngestionBatchStatus =
  | 'SUCCESS'
  | 'VALIDATION_FAILED'
  | 'ANOMALY_REJECTED'
  | 'DUPLICATE_SKIPPED'
  | 'PROVIDER_ERROR';

export interface PersistedIngestionBatch {
  id: string;
  batchId: string;
  provider: string;
  market: SupportedCountryCode;
  sourceTimestamp?: string;
  retrievedAt: string;
  environment: DataEnvironment;
  isSimulated: boolean;
  status: IngestionBatchStatus;
  recordCount: number;
  errorMessage?: string;
  createdAt: string;
}

export interface NewIngestionBatch {
  batchId: string;
  provider: string;
  market: SupportedCountryCode;
  sourceTimestamp?: string;
  retrievedAt: string;
  environment?: DataEnvironment;
  isSimulated?: boolean;
  status: IngestionBatchStatus;
  recordCount: number;
  errorMessage?: string;
}

export interface IIngestionBatchRepository {
  recordBatch(batch: NewIngestionBatch): Promise<PersistedIngestionBatch>;
  getBatch(batchId: string): Promise<PersistedIngestionBatch | null>;
  getRecentBatches(limit?: number, environment?: DataEnvironment): Promise<PersistedIngestionBatch[]>;
  clear(): Promise<void>;
}
