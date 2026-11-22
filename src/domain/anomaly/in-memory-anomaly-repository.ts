import {
  PersistedAnomalyEvent,
  AnomalyQueryOptions,
  IAnomalyAuditRepository,
} from './types';
import { DataEnvironment } from '@/domain/environment/types';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';

export class InMemoryAnomalyAuditRepository implements IAnomalyAuditRepository {
  private events: PersistedAnomalyEvent[] = [];
  private counter = 0;

  async saveEvent(
    event: Omit<PersistedAnomalyEvent, 'id' | 'detectedAt'>
  ): Promise<PersistedAnomalyEvent> {
    assertRecordEnvironmentMatch(
      { environment: event.environment, isSimulated: event.isSimulated },
      event.environment
    );

    this.counter++;
    const fullEvent: PersistedAnomalyEvent = {
      ...event,
      id: `anom_${this.counter}_${Date.now()}`,
      detectedAt: new Date().toISOString(),
    };

    this.events.push(fullEvent);
    return fullEvent;
  }

  async getEvents(options?: AnomalyQueryOptions): Promise<PersistedAnomalyEvent[]> {
    let filtered = [...this.events];

    if (options?.environment) {
      filtered = filtered.filter((e) => e.environment === options.environment);
    }

    if (options?.provider) {
      filtered = filtered.filter((e) => e.provider === options.provider);
    }

    if (options?.severity) {
      filtered = filtered.filter((e) => e.severity === options.severity);
    }

    if (options?.action) {
      filtered = filtered.filter((e) => e.action === options.action);
    }

    if (options?.sinceTimestamp) {
      const sinceMs = new Date(options.sinceTimestamp).getTime();
      filtered = filtered.filter((e) => new Date(e.detectedAt).getTime() >= sinceMs);
    }

    if (options?.untilTimestamp) {
      const untilMs = new Date(options.untilTimestamp).getTime();
      filtered = filtered.filter((e) => new Date(e.detectedAt).getTime() <= untilMs);
    }

    // Sort descending by detectedAt
    filtered.sort(
      (a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime()
    );

    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? 50;
    return filtered.slice(offset, offset + limit);
  }

  async getEventCount(environment?: DataEnvironment): Promise<number> {
    if (environment) {
      return this.events.filter((e) => e.environment === environment).length;
    }
    return this.events.length;
  }

  async clear(): Promise<void> {
    this.events = [];
    this.counter = 0;
  }
}

export const defaultAnomalyAuditRepository = new InMemoryAnomalyAuditRepository();
