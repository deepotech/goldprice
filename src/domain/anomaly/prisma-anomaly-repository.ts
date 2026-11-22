import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import {
  PersistedAnomalyEvent,
  AnomalyQueryOptions,
  IAnomalyAuditRepository,
} from './types';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';
import { DataEnvironment } from '@/domain/environment/types';
import { AnomalyAction, AnomalyStatus } from './anomaly-detector';

export class PrismaAnomalyAuditRepository implements IAnomalyAuditRepository {
  private assertDatabaseAvailable(): void {
    if (!isDatabaseConfigured()) {
      throw new Error(
        'DATABASE_UNAVAILABLE: PostgreSQL is not configured (DATABASE_URL missing)'
      );
    }
  }

  async saveEvent(
    event: Omit<PersistedAnomalyEvent, 'id' | 'detectedAt'>
  ): Promise<PersistedAnomalyEvent> {
    this.assertDatabaseAvailable();

    assertRecordEnvironmentMatch(
      { environment: event.environment, isSimulated: event.isSimulated },
      event.environment
    );

    const sourceDate = new Date(event.sourceTimestamp);

    const created = await prisma.anomalyEvent.create({
      data: {
        provider: event.provider,
        eventType: event.eventType,
        severity: event.severity,
        action: event.action,
        originalPriceUSD: new Prisma.Decimal(event.originalPriceUSD),
        referencePriceUSD:
          event.referencePriceUSD !== undefined
            ? new Prisma.Decimal(event.referencePriceUSD)
            : null,
        secondaryPriceUSD:
          event.secondaryPriceUSD !== undefined
            ? new Prisma.Decimal(event.secondaryPriceUSD)
            : null,
        changePercent: new Prisma.Decimal(event.changePercent),
        secondaryDiffPercent:
          event.secondaryDiffPercent !== undefined
            ? new Prisma.Decimal(event.secondaryDiffPercent)
            : null,
        sourceTimestamp: sourceDate,
        verificationStatus: event.verificationStatus,
        reasonAr: event.reasonAr,
        environment: event.environment,
        isSimulated: event.isSimulated,
        metadata: (event.metadata as Prisma.InputJsonValue) ?? undefined,
      },
    });

    return {
      id: created.id,
      provider: created.provider,
      eventType: created.eventType as AnomalyStatus,
      severity: created.severity as 'INFO' | 'WARNING' | 'CRITICAL',
      action: created.action as AnomalyAction,
      originalPriceUSD: created.originalPriceUSD.toNumber(),
      referencePriceUSD: created.referencePriceUSD?.toNumber(),
      secondaryPriceUSD: created.secondaryPriceUSD?.toNumber(),
      changePercent: created.changePercent.toNumber(),
      secondaryDiffPercent: created.secondaryDiffPercent?.toNumber(),
      sourceTimestamp: created.sourceTimestamp.toISOString(),
      detectedAt: created.detectedAt.toISOString(),
      verificationStatus: created.verificationStatus,
      reasonAr: created.reasonAr,
      environment: created.environment as DataEnvironment,
      isSimulated: created.isSimulated,
      metadata: created.metadata as Record<string, unknown> | undefined,
    };
  }

  async getEvents(options?: AnomalyQueryOptions): Promise<PersistedAnomalyEvent[]> {
    this.assertDatabaseAvailable();

    const limit = Math.min(Math.max(1, options?.limit ?? 50), 200);
    const offset = Math.max(0, options?.offset ?? 0);

    const where: Prisma.AnomalyEventWhereInput = {};

    if (options?.environment) {
      where.environment = options.environment;
    }
    if (options?.provider) {
      where.provider = options.provider;
    }
    if (options?.severity) {
      where.severity = options.severity;
    }
    if (options?.action) {
      where.action = options.action;
    }
    if (options?.sinceTimestamp || options?.untilTimestamp) {
      where.detectedAt = {};
      if (options.sinceTimestamp) {
        where.detectedAt.gte = new Date(options.sinceTimestamp);
      }
      if (options.untilTimestamp) {
        where.detectedAt.lte = new Date(options.untilTimestamp);
      }
    }

    const rows = await prisma.anomalyEvent.findMany({
      where,
      orderBy: {
        detectedAt: 'desc',
      },
      skip: offset,
      take: limit,
    });

    return rows.map((created) => ({
      id: created.id,
      provider: created.provider,
      eventType: created.eventType as AnomalyStatus,
      severity: created.severity as 'INFO' | 'WARNING' | 'CRITICAL',
      action: created.action as AnomalyAction,
      originalPriceUSD: created.originalPriceUSD.toNumber(),
      referencePriceUSD: created.referencePriceUSD?.toNumber(),
      secondaryPriceUSD: created.secondaryPriceUSD?.toNumber(),
      changePercent: created.changePercent.toNumber(),
      secondaryDiffPercent: created.secondaryDiffPercent?.toNumber(),
      sourceTimestamp: created.sourceTimestamp.toISOString(),
      detectedAt: created.detectedAt.toISOString(),
      verificationStatus: created.verificationStatus,
      reasonAr: created.reasonAr,
      environment: created.environment as DataEnvironment,
      isSimulated: created.isSimulated,
      metadata: created.metadata as Record<string, unknown> | undefined,
    }));
  }

  async getEventCount(environment?: DataEnvironment): Promise<number> {
    this.assertDatabaseAvailable();
    const where: Prisma.AnomalyEventWhereInput = {};
    if (environment) {
      where.environment = environment;
    }
    return prisma.anomalyEvent.count({ where });
  }

  async clear(): Promise<void> {
    this.assertDatabaseAvailable();
    await prisma.anomalyEvent.deleteMany();
  }
}
