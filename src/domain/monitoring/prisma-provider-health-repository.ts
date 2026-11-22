import 'server-only';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import {
  PersistedProviderHealth,
  IProviderHealthRepository,
  ProviderServiceStatus,
} from './types';
import { DataEnvironment } from '@/domain/environment/types';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';

export class PrismaProviderHealthRepository implements IProviderHealthRepository {
  private assertDatabaseAvailable(): void {
    if (!isDatabaseConfigured()) {
      throw new Error(
        'DATABASE_UNAVAILABLE: PostgreSQL is not configured (DATABASE_URL missing)'
      );
    }
  }

  async recordHealth(health: PersistedProviderHealth): Promise<PersistedProviderHealth> {
    this.assertDatabaseAvailable();

    assertRecordEnvironmentMatch(
      { environment: health.environment, isSimulated: health.environment === 'SIMULATED' },
      health.environment
    );

    const checkedDate = new Date(health.checkedAt);
    const lastSuccess = health.lastSuccessfulRequestAt
      ? new Date(health.lastSuccessfulRequestAt)
      : null;
    const lastFailed = health.lastFailedRequestAt
      ? new Date(health.lastFailedRequestAt)
      : null;

    const saved = await prisma.providerHealth.upsert({
      where: {
        unique_provider_environment: {
          provider: health.provider,
          environment: health.environment,
        },
      },
      update: {
        status: health.status,
        isConfigured: health.isConfigured,
        isAvailable: health.isAvailable,
        lastSuccessfulRequestAt: lastSuccess,
        lastFailedRequestAt: lastFailed,
        consecutiveFailures: health.consecutiveFailures,
        lastErrorCode: health.lastErrorCode ?? null,
        lastLatencyMs: health.lastLatencyMs ?? null,
        checkedAt: checkedDate,
      },
      create: {
        provider: health.provider,
        status: health.status,
        isConfigured: health.isConfigured,
        isAvailable: health.isAvailable,
        lastSuccessfulRequestAt: lastSuccess,
        lastFailedRequestAt: lastFailed,
        consecutiveFailures: health.consecutiveFailures,
        lastErrorCode: health.lastErrorCode ?? null,
        lastLatencyMs: health.lastLatencyMs ?? null,
        environment: health.environment,
        checkedAt: checkedDate,
      },
    });

    return {
      id: saved.id,
      provider: saved.provider,
      status: saved.status as ProviderServiceStatus,
      isConfigured: saved.isConfigured,
      isAvailable: saved.isAvailable,
      lastSuccessfulRequestAt: saved.lastSuccessfulRequestAt?.toISOString(),
      lastFailedRequestAt: saved.lastFailedRequestAt?.toISOString(),
      consecutiveFailures: saved.consecutiveFailures,
      lastErrorCode: saved.lastErrorCode ?? undefined,
      lastLatencyMs: saved.lastLatencyMs ?? undefined,
      environment: saved.environment as DataEnvironment,
      checkedAt: saved.checkedAt.toISOString(),
    };
  }

  async getHealth(
    provider: string,
    environment: DataEnvironment
  ): Promise<PersistedProviderHealth | null> {
    this.assertDatabaseAvailable();

    const saved = await prisma.providerHealth.findUnique({
      where: {
        unique_provider_environment: {
          provider,
          environment,
        },
      },
    });

    if (!saved) return null;

    return {
      id: saved.id,
      provider: saved.provider,
      status: saved.status as ProviderServiceStatus,
      isConfigured: saved.isConfigured,
      isAvailable: saved.isAvailable,
      lastSuccessfulRequestAt: saved.lastSuccessfulRequestAt?.toISOString(),
      lastFailedRequestAt: saved.lastFailedRequestAt?.toISOString(),
      consecutiveFailures: saved.consecutiveFailures,
      lastErrorCode: saved.lastErrorCode ?? undefined,
      lastLatencyMs: saved.lastLatencyMs ?? undefined,
      environment: saved.environment as DataEnvironment,
      checkedAt: saved.checkedAt.toISOString(),
    };
  }

  async getAllHealth(environment: DataEnvironment): Promise<PersistedProviderHealth[]> {
    this.assertDatabaseAvailable();

    const rows = await prisma.providerHealth.findMany({
      where: {
        environment,
      },
      orderBy: {
        checkedAt: 'desc',
      },
    });

    return rows.map((saved) => ({
      id: saved.id,
      provider: saved.provider,
      status: saved.status as ProviderServiceStatus,
      isConfigured: saved.isConfigured,
      isAvailable: saved.isAvailable,
      lastSuccessfulRequestAt: saved.lastSuccessfulRequestAt?.toISOString(),
      lastFailedRequestAt: saved.lastFailedRequestAt?.toISOString(),
      consecutiveFailures: saved.consecutiveFailures,
      lastErrorCode: saved.lastErrorCode ?? undefined,
      lastLatencyMs: saved.lastLatencyMs ?? undefined,
      environment: saved.environment as DataEnvironment,
      checkedAt: saved.checkedAt.toISOString(),
    }));
  }

  async clear(): Promise<void> {
    this.assertDatabaseAvailable();
    await prisma.providerHealth.deleteMany();
  }
}
