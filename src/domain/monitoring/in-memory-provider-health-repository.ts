import {
  PersistedProviderHealth,
  IProviderHealthRepository,
} from './types';
import { DataEnvironment } from '@/domain/environment/types';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';

export class InMemoryProviderHealthRepository implements IProviderHealthRepository {
  private records = new Map<string, PersistedProviderHealth>();

  private getKey(provider: string, environment: DataEnvironment): string {
    return `${provider}:${environment}`;
  }

  async recordHealth(health: PersistedProviderHealth): Promise<PersistedProviderHealth> {
    assertRecordEnvironmentMatch(
      { environment: health.environment, isSimulated: health.environment === 'SIMULATED' },
      health.environment
    );

    const key = this.getKey(health.provider, health.environment);
    const fullRecord: PersistedProviderHealth = {
      ...health,
      id: `health_${health.provider}_${Date.now()}`,
    };
    this.records.set(key, fullRecord);
    return fullRecord;
  }

  async getHealth(
    provider: string,
    environment: DataEnvironment
  ): Promise<PersistedProviderHealth | null> {
    const key = this.getKey(provider, environment);
    return this.records.get(key) ?? null;
  }

  async getAllHealth(environment: DataEnvironment): Promise<PersistedProviderHealth[]> {
    return Array.from(this.records.values()).filter((r) => r.environment === environment);
  }

  async clear(): Promise<void> {
    this.records.clear();
  }
}

export const defaultProviderHealthRepository = new InMemoryProviderHealthRepository();
