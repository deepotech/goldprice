import { IPriceSnapshotRepository } from './types';
import { InMemoryPriceSnapshotRepository } from './in-memory-price-snapshot-repository';
import { isDatabaseConfigured } from '@/lib/db/prisma';

let activeRepo: IPriceSnapshotRepository | undefined;

export function getPriceSnapshotRepository(): IPriceSnapshotRepository {
  if (activeRepo) {
    return activeRepo;
  }

  if (isDatabaseConfigured()) {
    // Dynamic import pattern or deferred loading
    try {
      const { PrismaPriceSnapshotRepository } = require('./prisma-price-snapshot-repository');
      activeRepo = new PrismaPriceSnapshotRepository();
      return activeRepo!;
    } catch {
      activeRepo = new InMemoryPriceSnapshotRepository();
      return activeRepo;
    }
  }

  activeRepo = new InMemoryPriceSnapshotRepository();
  return activeRepo;
}

export function setPriceSnapshotRepository(repo: IPriceSnapshotRepository): void {
  activeRepo = repo;
}
