import { IPriceHistoryRepository } from './types';
import { InMemoryPriceHistoryRepository, defaultPriceHistoryRepository } from './price-history-repository';
import { PrismaPriceHistoryRepository } from './prisma-price-history-repository';
import { isDatabaseConfigured } from '@/lib/db/prisma';

let activeHistoryRepo: IPriceHistoryRepository | undefined;

export function getPriceHistoryRepository(): IPriceHistoryRepository {
  if (activeHistoryRepo) {
    return activeHistoryRepo;
  }

  if (isDatabaseConfigured()) {
    activeHistoryRepo = new PrismaPriceHistoryRepository();
  } else {
    activeHistoryRepo = defaultPriceHistoryRepository;
  }

  return activeHistoryRepo;
}

export function setPriceHistoryRepository(repo: IPriceHistoryRepository): void {
  activeHistoryRepo = repo;
}
