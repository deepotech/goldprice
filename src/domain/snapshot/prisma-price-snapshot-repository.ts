import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import {
  PersistedPriceSnapshot,
  NewPriceSnapshot,
  SnapshotQueryOptions,
  IPriceSnapshotRepository,
} from './types';
import { SupportedCountryCode } from '@/config/countries.config';
import { assertRecordEnvironmentMatch } from '@/domain/environment/environment-guard';
import { DataEnvironment } from '@/domain/environment/types';
import { DataFreshnessStatus } from '@/domain/pricing/types';

export class PrismaPriceSnapshotRepository implements IPriceSnapshotRepository {
  private assertDatabaseAvailable(): void {
    if (!isDatabaseConfigured()) {
      throw new Error(
        'DATABASE_UNAVAILABLE: PostgreSQL is not configured (DATABASE_URL missing)'
      );
    }
  }

  async saveSnapshot(snapshot: NewPriceSnapshot): Promise<PersistedPriceSnapshot> {
    this.assertDatabaseAvailable();

    const isSimulated = snapshot.isSimulated ?? false;
    const environment: DataEnvironment =
      snapshot.environment ?? (isSimulated ? 'SIMULATED' : 'PRODUCTION');

    assertRecordEnvironmentMatch({ environment, isSimulated }, environment);

    const sourceDate = new Date(snapshot.sourceTimestamp);
    const retrievedDate = new Date(snapshot.retrievedAt);
    const validatedDate = new Date(snapshot.validatedAt);

    const saved = await prisma.priceSnapshot.create({
      data: {
        market: snapshot.market,
        currency: snapshot.currency,
        spotPriceUSD: new Prisma.Decimal(snapshot.spotPriceUSD),
        usdToCurrencyRate: new Prisma.Decimal(snapshot.usdToCurrencyRate),
        price24K: new Prisma.Decimal(snapshot.price24K),
        price22K: new Prisma.Decimal(snapshot.price22K),
        price21K: new Prisma.Decimal(snapshot.price21K),
        price18K: new Prisma.Decimal(snapshot.price18K),
        price14K: new Prisma.Decimal(snapshot.price14K),
        priceOunceLocal: new Prisma.Decimal(snapshot.priceOunceLocal),
        sourceProvider: snapshot.sourceProvider,
        sourceTimestamp: sourceDate,
        retrievedAt: retrievedDate,
        validatedAt: validatedDate,
        dataStatus: snapshot.dataStatus,
        environment,
        isSimulated,
        validationMetadata: (snapshot.validationMetadata as Prisma.InputJsonValue) ?? undefined,
      },
    });

    return {
      id: saved.id,
      market: saved.market as SupportedCountryCode,
      currency: saved.currency,
      spotPriceUSD: saved.spotPriceUSD.toNumber(),
      usdToCurrencyRate: saved.usdToCurrencyRate.toNumber(),
      price24K: saved.price24K.toNumber(),
      price22K: saved.price22K.toNumber(),
      price21K: saved.price21K.toNumber(),
      price18K: saved.price18K.toNumber(),
      price14K: saved.price14K.toNumber(),
      priceOunceLocal: saved.priceOunceLocal.toNumber(),
      sourceProvider: saved.sourceProvider,
      sourceTimestamp: saved.sourceTimestamp.toISOString(),
      retrievedAt: saved.retrievedAt.toISOString(),
      validatedAt: saved.validatedAt.toISOString(),
      dataStatus: saved.dataStatus as DataFreshnessStatus,
      environment: saved.environment as DataEnvironment,
      isSimulated: saved.isSimulated,
      validationMetadata: saved.validationMetadata as Record<string, unknown> | undefined,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  async getLatestSnapshot(
    market: SupportedCountryCode,
    environment?: DataEnvironment,
    includeSimulated = false
  ): Promise<PersistedPriceSnapshot | null> {
    this.assertDatabaseAvailable();

    const targetEnv = environment ?? (includeSimulated ? 'SIMULATED' : 'PRODUCTION');

    const saved = await prisma.priceSnapshot.findFirst({
      where: {
        market,
        environment: targetEnv,
        isSimulated: includeSimulated,
      },
      orderBy: {
        sourceTimestamp: 'desc',
      },
    });

    if (!saved) return null;

    return {
      id: saved.id,
      market: saved.market as SupportedCountryCode,
      currency: saved.currency,
      spotPriceUSD: saved.spotPriceUSD.toNumber(),
      usdToCurrencyRate: saved.usdToCurrencyRate.toNumber(),
      price24K: saved.price24K.toNumber(),
      price22K: saved.price22K.toNumber(),
      price21K: saved.price21K.toNumber(),
      price18K: saved.price18K.toNumber(),
      price14K: saved.price14K.toNumber(),
      priceOunceLocal: saved.priceOunceLocal.toNumber(),
      sourceProvider: saved.sourceProvider,
      sourceTimestamp: saved.sourceTimestamp.toISOString(),
      retrievedAt: saved.retrievedAt.toISOString(),
      validatedAt: saved.validatedAt.toISOString(),
      dataStatus: saved.dataStatus as DataFreshnessStatus,
      environment: saved.environment as DataEnvironment,
      isSimulated: saved.isSimulated,
      validationMetadata: saved.validationMetadata as Record<string, unknown> | undefined,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  async getSnapshots(options: SnapshotQueryOptions): Promise<PersistedPriceSnapshot[]> {
    this.assertDatabaseAvailable();

    const limit = Math.min(Math.max(1, options.limit ?? 50), 200);
    const targetEnv = options.environment ?? (options.includeSimulated ? 'SIMULATED' : 'PRODUCTION');

    const rows = await prisma.priceSnapshot.findMany({
      where: {
        market: options.market,
        environment: targetEnv,
        isSimulated: options.includeSimulated ?? false,
      },
      orderBy: {
        sourceTimestamp: 'desc',
      },
      take: limit,
    });

    return rows.map((saved) => ({
      id: saved.id,
      market: saved.market as SupportedCountryCode,
      currency: saved.currency,
      spotPriceUSD: saved.spotPriceUSD.toNumber(),
      usdToCurrencyRate: saved.usdToCurrencyRate.toNumber(),
      price24K: saved.price24K.toNumber(),
      price22K: saved.price22K.toNumber(),
      price21K: saved.price21K.toNumber(),
      price18K: saved.price18K.toNumber(),
      price14K: saved.price14K.toNumber(),
      priceOunceLocal: saved.priceOunceLocal.toNumber(),
      sourceProvider: saved.sourceProvider,
      sourceTimestamp: saved.sourceTimestamp.toISOString(),
      retrievedAt: saved.retrievedAt.toISOString(),
      validatedAt: saved.validatedAt.toISOString(),
      dataStatus: saved.dataStatus as DataFreshnessStatus,
      environment: saved.environment as DataEnvironment,
      isSimulated: saved.isSimulated,
      validationMetadata: saved.validationMetadata as Record<string, unknown> | undefined,
      createdAt: saved.createdAt.toISOString(),
    }));
  }

  async clear(): Promise<void> {
    this.assertDatabaseAvailable();
    await prisma.priceSnapshot.deleteMany();
  }
}
