import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import {
  PriceHistoryRecord,
  NewPriceHistoryRecord,
  HistoryQueryOptions,
  IPriceHistoryRepository,
  HistoricalValidationStatus,
} from './types';
import { SupportedCarat, SupportedCountryCode } from '@/config/countries.config';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';
import { DataEnvironment } from '@/domain/environment/types';

export class PrismaPriceHistoryRepository implements IPriceHistoryRepository {
  private assertDatabaseAvailable(): void {
    if (!isDatabaseConfigured()) {
      throw new Error(
        'DATABASE_UNAVAILABLE: PostgreSQL is not configured (DATABASE_URL missing)'
      );
    }
  }

  async saveRecord(record: NewPriceHistoryRecord): Promise<PriceHistoryRecord> {
    this.assertDatabaseAvailable();

    const environment: DataEnvironment =
      record.environment ?? (record.isSimulated ? 'SIMULATED' : 'PRODUCTION');

    // Strict security and isolation assertion
    assertRecordEnvironmentMatch({ environment, isSimulated: record.isSimulated }, environment);

    const sourceDate = new Date(record.sourceTimestamp);
    const retrievedDate = new Date(record.retrievalTimestamp);

    // Upsert ensures idempotent ingestion preventing duplicate rows for the same tick
    const saved = await prisma.historicalPrice.upsert({
      where: {
        unique_historical_observation: {
          market: record.countryCode,
          carat: record.carat,
          sourceProvider: record.provider,
          sourceTimestamp: sourceDate,
          environment,
          isSimulated: record.isSimulated,
        },
      },
      update: {
        pricePerGram: new Prisma.Decimal(record.pricePerGram),
        spotPriceUSD: new Prisma.Decimal(record.spotPriceUSD),
        exchangeRateToUSD: new Prisma.Decimal(record.exchangeRateToUSD),
        retrievedAt: retrievedDate,
        validationStatus: record.validationStatus,
        metadata: (record.metadata as Prisma.InputJsonValue) ?? undefined,
      },
      create: {
        market: record.countryCode,
        carat: record.carat,
        pricePerGram: new Prisma.Decimal(record.pricePerGram),
        currency: record.currency,
        spotPriceUSD: new Prisma.Decimal(record.spotPriceUSD),
        exchangeRateToUSD: new Prisma.Decimal(record.exchangeRateToUSD),
        sourceProvider: record.provider,
        sourceTimestamp: sourceDate,
        retrievedAt: retrievedDate,
        validationStatus: record.validationStatus,
        environment,
        isSimulated: record.isSimulated,
        metadata: (record.metadata as Prisma.InputJsonValue) ?? undefined,
      },
    });

    return {
      id: saved.id,
      countryCode: saved.market as SupportedCountryCode,
      carat: saved.carat as SupportedCarat,
      pricePerGram: saved.pricePerGram.toNumber(),
      currency: saved.currency,
      spotPriceUSD: saved.spotPriceUSD.toNumber(),
      exchangeRateToUSD: saved.exchangeRateToUSD.toNumber(),
      provider: saved.sourceProvider,
      sourceTimestamp: saved.sourceTimestamp.toISOString(),
      retrievalTimestamp: saved.retrievedAt.toISOString(),
      validationStatus: saved.validationStatus as HistoricalValidationStatus,
      environment: saved.environment as DataEnvironment,
      isSimulated: saved.isSimulated,
      metadata: saved.metadata as Record<string, unknown> | undefined,
    };
  }

  async saveBatch(records: Array<NewPriceHistoryRecord>): Promise<PriceHistoryRecord[]> {
    this.assertDatabaseAvailable();

    // Use Prisma transaction to ensure atomic batch writes
    return prisma.$transaction(async (tx) => {
      const results: PriceHistoryRecord[] = [];
      for (const record of records) {
        const environment: DataEnvironment =
          record.environment ?? (record.isSimulated ? 'SIMULATED' : 'PRODUCTION');

        assertRecordEnvironmentMatch({ environment, isSimulated: record.isSimulated }, environment);

        const sourceDate = new Date(record.sourceTimestamp);
        const retrievedDate = new Date(record.retrievalTimestamp);

        const saved = await tx.historicalPrice.upsert({
          where: {
            unique_historical_observation: {
              market: record.countryCode,
              carat: record.carat,
              sourceProvider: record.provider,
              sourceTimestamp: sourceDate,
              environment,
              isSimulated: record.isSimulated,
            },
          },
          update: {
            pricePerGram: new Prisma.Decimal(record.pricePerGram),
            spotPriceUSD: new Prisma.Decimal(record.spotPriceUSD),
            exchangeRateToUSD: new Prisma.Decimal(record.exchangeRateToUSD),
            retrievedAt: retrievedDate,
            validationStatus: record.validationStatus,
            metadata: (record.metadata as Prisma.InputJsonValue) ?? undefined,
          },
          create: {
            market: record.countryCode,
            carat: record.carat,
            pricePerGram: new Prisma.Decimal(record.pricePerGram),
            currency: record.currency,
            spotPriceUSD: new Prisma.Decimal(record.spotPriceUSD),
            exchangeRateToUSD: new Prisma.Decimal(record.exchangeRateToUSD),
            sourceProvider: record.provider,
            sourceTimestamp: sourceDate,
            retrievedAt: retrievedDate,
            validationStatus: record.validationStatus,
            environment,
            isSimulated: record.isSimulated,
            metadata: (record.metadata as Prisma.InputJsonValue) ?? undefined,
          },
        });

        results.push({
          id: saved.id,
          countryCode: saved.market as SupportedCountryCode,
          carat: saved.carat as SupportedCarat,
          pricePerGram: saved.pricePerGram.toNumber(),
          currency: saved.currency,
          spotPriceUSD: saved.spotPriceUSD.toNumber(),
          exchangeRateToUSD: saved.exchangeRateToUSD.toNumber(),
          provider: saved.sourceProvider,
          sourceTimestamp: saved.sourceTimestamp.toISOString(),
          retrievalTimestamp: saved.retrievedAt.toISOString(),
          validationStatus: saved.validationStatus as HistoricalValidationStatus,
          environment: saved.environment as DataEnvironment,
          isSimulated: saved.isSimulated,
          metadata: saved.metadata as Record<string, unknown> | undefined,
        });
      }
      return results;
    });
  }

  async getHistory(options: HistoryQueryOptions): Promise<PriceHistoryRecord[]> {
    this.assertDatabaseAvailable();

    const limit = Math.min(Math.max(1, options.limit ?? 50), 200);
    const offset = Math.max(0, options.offset ?? 0);
    const includeSimulated = options.includeSimulated ?? false;

    // Strict environment query filter
    const where: Prisma.HistoricalPriceWhereInput = {
      market: options.countryCode,
      isSimulated: includeSimulated,
    };

    if (options.environment) {
      where.environment = options.environment;
    } else {
      // If no explicit environment passed, enforce partition by simulated flag
      where.environment = includeSimulated ? 'SIMULATED' : 'PRODUCTION';
    }

    if (options.carat) {
      where.carat = options.carat;
    }

    if (options.sinceTimestamp || options.untilTimestamp) {
      where.sourceTimestamp = {};
      if (options.sinceTimestamp) {
        where.sourceTimestamp.gte = new Date(options.sinceTimestamp);
      }
      if (options.untilTimestamp) {
        where.sourceTimestamp.lte = new Date(options.untilTimestamp);
      }
    }

    const rows = await prisma.historicalPrice.findMany({
      where,
      orderBy: {
        sourceTimestamp: 'desc',
      },
      skip: offset,
      take: limit,
    });

    return rows.map((saved) => ({
      id: saved.id,
      countryCode: saved.market as SupportedCountryCode,
      carat: saved.carat as SupportedCarat,
      pricePerGram: saved.pricePerGram.toNumber(),
      currency: saved.currency,
      spotPriceUSD: saved.spotPriceUSD.toNumber(),
      exchangeRateToUSD: saved.exchangeRateToUSD.toNumber(),
      provider: saved.sourceProvider,
      sourceTimestamp: saved.sourceTimestamp.toISOString(),
      retrievalTimestamp: saved.retrievedAt.toISOString(),
      validationStatus: saved.validationStatus as HistoricalValidationStatus,
      environment: saved.environment as DataEnvironment,
      isSimulated: saved.isSimulated,
      metadata: saved.metadata as Record<string, unknown> | undefined,
    }));
  }

  async getRecordCount(isSimulated = false, environment?: DataEnvironment): Promise<number> {
    this.assertDatabaseAvailable();

    const where: Prisma.HistoricalPriceWhereInput = {
      isSimulated,
    };

    if (environment) {
      where.environment = environment;
    }

    return prisma.historicalPrice.count({ where });
  }

  async clear(): Promise<void> {
    this.assertDatabaseAvailable();
    await prisma.historicalPrice.deleteMany();
  }
}
