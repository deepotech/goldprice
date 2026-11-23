import {
  PersistedPriceSnapshot,
  NewPriceSnapshot,
  SnapshotQueryOptions,
  IPriceSnapshotRepository,
} from './types';
import { SupportedCountryCode } from '@/config/countries.config';
import { DataEnvironment } from '@/domain/environment/types';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';

export class InMemoryPriceSnapshotRepository implements IPriceSnapshotRepository {
  private snapshots: PersistedPriceSnapshot[] = [];

  async saveSnapshot(snapshot: NewPriceSnapshot): Promise<PersistedPriceSnapshot> {
    const isSimulated = snapshot.isSimulated ?? false;
    const environment: DataEnvironment =
      snapshot.environment ?? (isSimulated ? 'SIMULATED' : 'PRODUCTION');

    assertRecordEnvironmentMatch({ environment, isSimulated }, environment);

    const record: PersistedPriceSnapshot = {
      id: `snapshot_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      market: snapshot.market,
      currency: snapshot.currency,
      spotPriceUSD: snapshot.spotPriceUSD,
      usdToCurrencyRate: snapshot.usdToCurrencyRate,
      price24K: snapshot.price24K,
      price22K: snapshot.price22K,
      price21K: snapshot.price21K,
      price18K: snapshot.price18K,
      price14K: snapshot.price14K,
      priceOunceLocal: snapshot.priceOunceLocal,
      sourceProvider: snapshot.sourceProvider,
      sourceTimestamp: snapshot.sourceTimestamp,
      retrievedAt: snapshot.retrievedAt,
      validatedAt: snapshot.validatedAt,
      dataStatus: snapshot.dataStatus,
      environment,
      isSimulated,
      validationMetadata: snapshot.validationMetadata,
      createdAt: new Date().toISOString(),
    };

    this.snapshots.unshift(record);
    return record;
  }

  async getLatestSnapshot(
    market: SupportedCountryCode,
    environment?: DataEnvironment,
    includeSimulated = false
  ): Promise<PersistedPriceSnapshot | null> {
    const targetEnv = environment ?? (includeSimulated ? 'SIMULATED' : 'PRODUCTION');
    const found = this.snapshots.find(
      (s) => s.market === market && s.environment === targetEnv && s.isSimulated === includeSimulated
    );
    return found ?? null;
  }

  async getSnapshots(options: SnapshotQueryOptions): Promise<PersistedPriceSnapshot[]> {
    const targetEnv = options.environment ?? (options.includeSimulated ? 'SIMULATED' : 'PRODUCTION');
    const limit = options.limit ?? 50;

    return this.snapshots
      .filter(
        (s) =>
          s.market === options.market &&
          s.environment === targetEnv &&
          s.isSimulated === (options.includeSimulated ?? false)
      )
      .slice(0, limit);
  }

  async clear(): Promise<void> {
    this.snapshots = [];
  }
}
