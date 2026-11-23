import 'server-only';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import {
  PersistedIngestionBatch,
  NewIngestionBatch,
  IngestionBatchStatus,
  IIngestionBatchRepository,
} from './types';
import { SupportedCountryCode } from '@/config/countries.config';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';
import { DataEnvironment } from '@/domain/environment/types';

export class PrismaIngestionBatchRepository implements IIngestionBatchRepository {
  private assertDatabaseAvailable(): void {
    if (!isDatabaseConfigured()) {
      throw new Error(
        'DATABASE_UNAVAILABLE: PostgreSQL is not configured (DATABASE_URL missing)'
      );
    }
  }

  async recordBatch(batch: NewIngestionBatch): Promise<PersistedIngestionBatch> {
    this.assertDatabaseAvailable();

    const isSimulated = batch.isSimulated ?? false;
    const environment: DataEnvironment =
      batch.environment ?? (isSimulated ? 'SIMULATED' : 'PRODUCTION');

    assertRecordEnvironmentMatch({ environment, isSimulated }, environment);

    const sourceDate = batch.sourceTimestamp ? new Date(batch.sourceTimestamp) : null;
    const retrievedDate = new Date(batch.retrievedAt);

    const saved = await prisma.ingestionBatch.upsert({
      where: {
        batchId: batch.batchId,
      },
      update: {
        provider: batch.provider,
        market: batch.market,
        sourceTimestamp: sourceDate,
        retrievedAt: retrievedDate,
        status: batch.status,
        recordCount: batch.recordCount,
        errorMessage: batch.errorMessage ?? null,
      },
      create: {
        batchId: batch.batchId,
        provider: batch.provider,
        market: batch.market,
        sourceTimestamp: sourceDate,
        retrievedAt: retrievedDate,
        environment,
        isSimulated,
        status: batch.status,
        recordCount: batch.recordCount,
        errorMessage: batch.errorMessage ?? null,
      },
    });

    return {
      id: saved.id,
      batchId: saved.batchId,
      provider: saved.provider,
      market: saved.market as SupportedCountryCode,
      sourceTimestamp: saved.sourceTimestamp?.toISOString(),
      retrievedAt: saved.retrievedAt.toISOString(),
      environment: saved.environment as DataEnvironment,
      isSimulated: saved.isSimulated,
      status: saved.status as IngestionBatchStatus,
      recordCount: saved.recordCount,
      errorMessage: saved.errorMessage ?? undefined,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  async getBatch(batchId: string): Promise<PersistedIngestionBatch | null> {
    this.assertDatabaseAvailable();

    const saved = await prisma.ingestionBatch.findUnique({
      where: { batchId },
    });

    if (!saved) return null;

    return {
      id: saved.id,
      batchId: saved.batchId,
      provider: saved.provider,
      market: saved.market as SupportedCountryCode,
      sourceTimestamp: saved.sourceTimestamp?.toISOString(),
      retrievedAt: saved.retrievedAt.toISOString(),
      environment: saved.environment as DataEnvironment,
      isSimulated: saved.isSimulated,
      status: saved.status as IngestionBatchStatus,
      recordCount: saved.recordCount,
      errorMessage: saved.errorMessage ?? undefined,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  async getRecentBatches(limit = 20, environment?: DataEnvironment): Promise<PersistedIngestionBatch[]> {
    this.assertDatabaseAvailable();

    const safeLimit = Math.min(Math.max(1, limit), 100);
    const where = environment ? { environment } : undefined;

    const rows = await prisma.ingestionBatch.findMany({
      where,
      orderBy: { retrievedAt: 'desc' },
      take: safeLimit,
    });

    return rows.map((saved) => ({
      id: saved.id,
      batchId: saved.batchId,
      provider: saved.provider,
      market: saved.market as SupportedCountryCode,
      sourceTimestamp: saved.sourceTimestamp?.toISOString(),
      retrievedAt: saved.retrievedAt.toISOString(),
      environment: saved.environment as DataEnvironment,
      isSimulated: saved.isSimulated,
      status: saved.status as IngestionBatchStatus,
      recordCount: saved.recordCount,
      errorMessage: saved.errorMessage ?? undefined,
      createdAt: saved.createdAt.toISOString(),
    }));
  }

  async clear(): Promise<void> {
    this.assertDatabaseAvailable();
    await prisma.ingestionBatch.deleteMany();
  }
}
