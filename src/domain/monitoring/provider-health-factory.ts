import { IProviderHealthRepository } from './types';
import { InMemoryProviderHealthRepository, defaultProviderHealthRepository } from './in-memory-provider-health-repository';
import { PrismaProviderHealthRepository } from './prisma-provider-health-repository';
import { isDatabaseConfigured } from '@/lib/db/prisma';

let activeHealthRepo: IProviderHealthRepository | undefined;

export function getProviderHealthRepository(): IProviderHealthRepository {
  if (activeHealthRepo) {
    return activeHealthRepo;
  }

  if (isDatabaseConfigured()) {
    activeHealthRepo = new PrismaProviderHealthRepository();
  } else {
    activeHealthRepo = defaultProviderHealthRepository;
  }

  return activeHealthRepo;
}

export function setProviderHealthRepository(repo: IProviderHealthRepository): void {
  activeHealthRepo = repo;
}
