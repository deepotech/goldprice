import 'server-only';
import { PrismaClient } from '@prisma/client';

/**
 * Prisma Client Singleton for Next.js App Router (Phase 3 Foundation)
 * - Guarantees a single connection pool across HMR reloads in development.
 * - Prevents connection exhaustion in serverless environments.
 * - Server-only: will fail compilation if imported into a client bundle.
 */

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL;
  return Boolean(url && url.trim().length > 0 && !url.includes('placeholder'));
}

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['error', 'warn']
        : ['error'],
  });
}

export const prisma: PrismaClient =
  globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Diagnostic database health probe.
 * Returns latency and connectivity status without leaking credentials.
 */
export async function checkDatabaseHealth(): Promise<{
  isConfigured: boolean;
  isConnected: boolean;
  latencyMs?: number;
  error?: string;
}> {
  if (!isDatabaseConfigured()) {
    return {
      isConfigured: false,
      isConnected: false,
      error: 'DATABASE_URL environment variable is not configured',
    };
  }

  const startTime = Date.now();
  try {
    // Timeout probe at 3000ms to prevent hanging requests during connection issues
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('DATABASE_CONNECTION_TIMEOUT')), 3000)
      ),
    ]);

    const latencyMs = Date.now() - startTime;
    return {
      isConfigured: true,
      isConnected: true,
      latencyMs,
    };
  } catch (err: unknown) {
    const message = (err as Error)?.message || 'Database connection failed';
    return {
      isConfigured: true,
      isConnected: false,
      error: message.includes('DATABASE_CONNECTION_TIMEOUT')
        ? 'Connection timed out after 3000ms'
        : 'Failed to connect to PostgreSQL database',
    };
  }
}
