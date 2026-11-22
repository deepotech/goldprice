import { IAnomalyAuditRepository } from './types';
import { InMemoryAnomalyAuditRepository, defaultAnomalyAuditRepository } from './in-memory-anomaly-repository';
import { PrismaAnomalyAuditRepository } from './prisma-anomaly-repository';
import { isDatabaseConfigured } from '@/lib/db/prisma';

let activeAnomalyRepo: IAnomalyAuditRepository | undefined;

export function getAnomalyAuditRepository(): IAnomalyAuditRepository {
  if (activeAnomalyRepo) {
    return activeAnomalyRepo;
  }

  if (isDatabaseConfigured()) {
    activeAnomalyRepo = new PrismaAnomalyAuditRepository();
  } else {
    activeAnomalyRepo = defaultAnomalyAuditRepository;
  }

  return activeAnomalyRepo;
}

export function setAnomalyAuditRepository(repo: IAnomalyAuditRepository): void {
  activeAnomalyRepo = repo;
}
