import { DataEnvironment } from '@/domain/environment/types';
import { AnomalyAction, AnomalyStatus } from './anomaly-detector';

export interface PersistedAnomalyEvent {
  id: string;
  provider: string;
  eventType: AnomalyStatus;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  action: AnomalyAction;
  originalPriceUSD: number;
  referencePriceUSD?: number;
  secondaryPriceUSD?: number;
  changePercent: number;
  secondaryDiffPercent?: number;
  sourceTimestamp: string;
  detectedAt: string;
  verificationStatus: string;
  reasonAr: string;
  environment: DataEnvironment;
  isSimulated: boolean;
  metadata?: Record<string, unknown>;
}

export interface AnomalyQueryOptions {
  provider?: string;
  environment?: DataEnvironment;
  severity?: 'INFO' | 'WARNING' | 'CRITICAL';
  action?: AnomalyAction;
  sinceTimestamp?: string;
  untilTimestamp?: string;
  limit?: number;
  offset?: number;
}

export interface IAnomalyAuditRepository {
  saveEvent(
    event: Omit<PersistedAnomalyEvent, 'id' | 'detectedAt'>
  ): Promise<PersistedAnomalyEvent>;
  getEvents(options?: AnomalyQueryOptions): Promise<PersistedAnomalyEvent[]>;
  getEventCount(environment?: DataEnvironment): Promise<number>;
  clear(): Promise<void>;
}
