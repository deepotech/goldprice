import {
  PersistedIngestionBatch,
  NewIngestionBatch,
  IIngestionBatchRepository,
} from './types';
import { DataEnvironment } from '@/domain/environment/types';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';

export class InMemoryIngestionBatchRepository implements IIngestionBatchRepository {
  private batches: PersistedIngestionBatch[] = [];

  async recordBatch(batch: NewIngestionBatch): Promise<PersistedIngestionBatch> {
    const isSimulated = batch.isSimulated ?? false;
    const environment: DataEnvironment =
      batch.environment ?? (isSimulated ? 'SIMULATED' : 'PRODUCTION');

    assertRecordEnvironmentMatch({ environment, isSimulated }, environment);

    const existingIdx = this.batches.findIndex((b) => b.batchId === batch.batchId);
    const record: PersistedIngestionBatch = {
      id: existingIdx >= 0 ? this.batches[existingIdx].id : `batch_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      batchId: batch.batchId,
      provider: batch.provider,
      market: batch.market,
      sourceTimestamp: batch.sourceTimestamp,
      retrievedAt: batch.retrievedAt,
      environment,
      isSimulated,
      status: batch.status,
      recordCount: batch.recordCount,
      errorMessage: batch.errorMessage,
      createdAt: existingIdx >= 0 ? this.batches[existingIdx].createdAt : new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      this.batches[existingIdx] = record;
    } else {
      this.batches.unshift(record);
    }

    return record;
  }

  async getBatch(batchId: string): Promise<PersistedIngestionBatch | null> {
    const found = this.batches.find((b) => b.batchId === batchId);
    return found ?? null;
  }

  async getRecentBatches(limit = 20, environment?: DataEnvironment): Promise<PersistedIngestionBatch[]> {
    const filtered = environment ? this.batches.filter((b) => b.environment === environment) : this.batches;
    return filtered.slice(0, limit);
  }

  async clear(): Promise<void> {
    this.batches = [];
  }
}
