import { IIngestionBatchRepository } from './types';
import { InMemoryIngestionBatchRepository } from './in-memory-ingestion-batch-repository';
import { isDatabaseConfigured } from '@/lib/db/prisma';

let activeRepo: IIngestionBatchRepository | undefined;

export function getIngestionBatchRepository(): IIngestionBatchRepository {
  if (activeRepo) {
    return activeRepo;
  }

  if (isDatabaseConfigured()) {
    try {
      const { PrismaIngestionBatchRepository } = require('./prisma-ingestion-batch-repository');
      activeRepo = new PrismaIngestionBatchRepository();
      return activeRepo!;
    } catch {
      activeRepo = new InMemoryIngestionBatchRepository();
      return activeRepo;
    }
  }

  activeRepo = new InMemoryIngestionBatchRepository();
  return activeRepo;
}

export function setIngestionBatchRepository(repo: IIngestionBatchRepository): void {
  activeRepo = repo;
}
