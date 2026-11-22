import { DataEnvironment } from '@/domain/environment/types';

export type ProviderServiceStatus =
  | 'READY'
  | 'NOT_CONFIGURED'
  | 'OUTAGE'
  | 'DEGRADED';

export interface PersistedProviderHealth {
  id?: string;
  provider: string;
  status: ProviderServiceStatus;
  isConfigured: boolean;
  isAvailable: boolean;
  lastSuccessfulRequestAt?: string;
  lastFailedRequestAt?: string;
  consecutiveFailures: number;
  lastErrorCode?: string;
  lastLatencyMs?: number;
  environment: DataEnvironment;
  checkedAt: string;
}

export interface IProviderHealthRepository {
  recordHealth(health: PersistedProviderHealth): Promise<PersistedProviderHealth>;
  getHealth(
    provider: string,
    environment: DataEnvironment
  ): Promise<PersistedProviderHealth | null>;
  getAllHealth(environment: DataEnvironment): Promise<PersistedProviderHealth[]>;
  clear(): Promise<void>;
}
