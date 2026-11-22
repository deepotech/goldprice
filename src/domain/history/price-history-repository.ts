/**
 * Price History Repository Implementation (Task 7)
 * Implements price history storage with guaranteed data isolation:
 * Simulated and real records are strictly quarantined and never mixed.
 */

import {
  PriceHistoryRecord,
  HistoryQueryOptions,
  IPriceHistoryRepository,
} from './types';

export class InMemoryPriceHistoryRepository implements IPriceHistoryRepository {
  private productionRecords: PriceHistoryRecord[] = [];
  private simulatedRecords: PriceHistoryRecord[] = [];
  private counter = 0;

  async saveRecord(record: Omit<PriceHistoryRecord, 'id'>): Promise<PriceHistoryRecord> {
    this.counter++;
    const fullRecord: PriceHistoryRecord = {
      ...record,
      id: `hist_${this.counter}_${Date.now()}`,
    };

    if (fullRecord.isSimulated) {
      this.simulatedRecords.push(fullRecord);
    } else {
      this.productionRecords.push(fullRecord);
    }

    return fullRecord;
  }

  async saveBatch(records: Array<Omit<PriceHistoryRecord, 'id'>>): Promise<PriceHistoryRecord[]> {
    const saved: PriceHistoryRecord[] = [];
    for (const rec of records) {
      saved.push(await this.saveRecord(rec));
    }
    return saved;
  }

  async getHistory(options: HistoryQueryOptions): Promise<PriceHistoryRecord[]> {
    const limit = options.limit ?? 50;
    const includeSimulated = options.includeSimulated ?? false;

    // Strict data isolation: select target partition
    const sourceList = includeSimulated
      ? this.simulatedRecords
      : this.productionRecords;

    let filtered = sourceList.filter(
      (r) => r.countryCode === options.countryCode && r.isSimulated === includeSimulated
    );

    if (options.carat) {
      filtered = filtered.filter((r) => r.carat === options.carat);
    }

    if (options.sinceTimestamp) {
      const sinceMs = new Date(options.sinceTimestamp).getTime();
      filtered = filtered.filter(
        (r) => new Date(r.sourceTimestamp).getTime() >= sinceMs
      );
    }

    // Sort descending by sourceTimestamp
    filtered.sort(
      (a, b) => new Date(b.sourceTimestamp).getTime() - new Date(a.sourceTimestamp).getTime()
    );

    return filtered.slice(0, limit);
  }

  async getRecordCount(isSimulated = false): Promise<number> {
    return isSimulated ? this.simulatedRecords.length : this.productionRecords.length;
  }

  async clear(): Promise<void> {
    this.productionRecords = [];
    this.simulatedRecords = [];
    this.counter = 0;
  }
}

export const defaultPriceHistoryRepository = new InMemoryPriceHistoryRepository();
