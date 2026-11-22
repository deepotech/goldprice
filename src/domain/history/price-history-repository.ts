/**
 * Price History Repository Implementation (Task 7)
 * Implements price history storage with guaranteed data isolation:
 * Simulated and real records are strictly quarantined and never mixed.
 */

import {
  PriceHistoryRecord,
  NewPriceHistoryRecord,
  HistoryQueryOptions,
  IPriceHistoryRepository,
} from './types';
import { DataEnvironment } from '@/domain/environment/types';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';

export class InMemoryPriceHistoryRepository implements IPriceHistoryRepository {
  private productionRecords: PriceHistoryRecord[] = [];
  private simulatedRecords: PriceHistoryRecord[] = [];
  private counter = 0;

  private getObservationKey(record: NewPriceHistoryRecord): string {
    return [
      record.countryCode,
      record.carat,
      record.provider,
      record.sourceTimestamp,
      record.environment ?? (record.isSimulated ? 'SIMULATED' : 'PRODUCTION'),
      record.isSimulated,
    ].join(':');
  }

  async saveRecord(
    record: NewPriceHistoryRecord,
    options?: { deduplicate?: boolean }
  ): Promise<PriceHistoryRecord> {
    const environment: DataEnvironment =
      record.environment ?? (record.isSimulated ? 'SIMULATED' : 'PRODUCTION');

    // Strict integrity check
    assertRecordEnvironmentMatch({ environment, isSimulated: record.isSimulated }, environment);

    const recordToSave = {
      ...record,
      environment,
    };

    const targetList = recordToSave.isSimulated
      ? this.simulatedRecords
      : this.productionRecords;

    // Idempotent deduplication if enabled or requested
    if (options?.deduplicate) {
      const key = this.getObservationKey(recordToSave);
      const existingIndex = targetList.findIndex((r) => this.getObservationKey(r) === key);

      if (existingIndex >= 0) {
        const updated: PriceHistoryRecord = {
          ...targetList[existingIndex],
          ...recordToSave,
          id: targetList[existingIndex].id,
        };
        targetList[existingIndex] = updated;
        return updated;
      }
    }

    this.counter++;
    const fullRecord: PriceHistoryRecord = {
      ...recordToSave,
      id: `hist_${this.counter}_${Date.now()}`,
    };

    targetList.push(fullRecord);
    return fullRecord;
  }

  async saveRecordIdempotent(
    record: NewPriceHistoryRecord
  ): Promise<PriceHistoryRecord> {
    return this.saveRecord(record, { deduplicate: true });
  }

  async saveBatch(records: Array<NewPriceHistoryRecord>): Promise<PriceHistoryRecord[]> {
    const saved: PriceHistoryRecord[] = [];
    for (const rec of records) {
      saved.push(await this.saveRecord(rec));
    }
    return saved;
  }

  async getHistory(options: HistoryQueryOptions): Promise<PriceHistoryRecord[]> {
    const limit = options.limit ?? 50;
    const offset = options.offset ?? 0;
    const includeSimulated = options.includeSimulated ?? false;

    // Strict data isolation: select target partition
    const sourceList = includeSimulated
      ? this.simulatedRecords
      : this.productionRecords;

    let filtered = sourceList.filter(
      (r) => r.countryCode === options.countryCode && r.isSimulated === includeSimulated
    );

    if (options.environment) {
      filtered = filtered.filter((r) => r.environment === options.environment);
    }

    if (options.carat) {
      filtered = filtered.filter((r) => r.carat === options.carat);
    }

    if (options.sinceTimestamp) {
      const sinceMs = new Date(options.sinceTimestamp).getTime();
      filtered = filtered.filter(
        (r) => new Date(r.sourceTimestamp).getTime() >= sinceMs
      );
    }

    if (options.untilTimestamp) {
      const untilMs = new Date(options.untilTimestamp).getTime();
      filtered = filtered.filter(
        (r) => new Date(r.sourceTimestamp).getTime() <= untilMs
      );
    }

    // Sort descending by sourceTimestamp
    filtered.sort(
      (a, b) => new Date(b.sourceTimestamp).getTime() - new Date(a.sourceTimestamp).getTime()
    );

    return filtered.slice(offset, offset + limit);
  }

  async getRecordCount(isSimulated = false, environment?: DataEnvironment): Promise<number> {
    const list = isSimulated ? this.simulatedRecords : this.productionRecords;
    if (environment) {
      return list.filter((r) => r.environment === environment).length;
    }
    return list.length;
  }

  async clear(): Promise<void> {
    this.productionRecords = [];
    this.simulatedRecords = [];
    this.counter = 0;
  }
}

export const defaultPriceHistoryRepository = new InMemoryPriceHistoryRepository();
