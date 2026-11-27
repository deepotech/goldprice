/**
 * Distributed API Rate Limiter (Phase 6.2 / Remediated 6.2.4)
 *
 * Security & Proxy Trust Guarantees:
 * - Never trusts arbitrary client-supplied forwarding headers (CF-Connecting-IP,
 *   leftmost X-Forwarded-For) unless explicitly configured via TRUSTED_PROXY_PROVIDER.
 * - For Cloudflare -> Railway: trusts CF-Connecting-IP ONLY when TRUSTED_PROXY_PROVIDER=cloudflare,
 *   CLOUDFLARE_ORIGIN_SECRET is configured (non-empty), AND x-origin-verify matches in constant time.
 *   Fails closed to 'untrusted-proxy-bucket' if CLOUDFLARE_ORIGIN_SECRET is missing or mismatched.
 *   NOTE: Application-level header validation must be paired with origin access restrictions
 *   (e.g. Cloudflare Tunnel / Authenticated Origin Pulls / Railway private networking) so
 *   clients cannot bypass Cloudflare and connect directly to the origin.
 * - For Railway / reverse proxy: reads the rightmost N-th hop from X-Forwarded-For
 *   (appended by the trusted proxy, not spoofable by the client).
 * - If no trustworthy client IP can be established, falls back to a shared bounded bucket
 *   ('untrusted-proxy-bucket') rather than allowing spoofed headers to bypass limits.
 * - Uses RedisCacheAdapter.incrementWithWindow() atomically when Redis is configured.
 * - On Redis failure, degrades to a shared process-wide bounded local in-memory limiter
 *   (never unrestricted bypass). Note: in-memory fallback is per application instance and
 *   is NOT globally shared across multiple Railway replicas.
 */

import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getCacheAdapter } from '@/lib/cache/cache-factory';
import { ISharedCacheAdapter } from '@/lib/cache/types';
import { RedisCacheAdapter } from '@/lib/cache/redis-cache';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';
import { buildIsolatedCacheKey, resolveCurrentEnvironment } from '@/domain/environment/environment-guard';
import { recordMonitoringEvent } from '@/lib/monitoring/logger';

export type TrustedProxyProvider = 'none' | 'cloudflare' | 'railway' | 'reverse_proxy';

export interface RateLimitConfig {
  windowSeconds: number;
  maxRequests: number;
  keyPrefix?: string;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtEpochSeconds: number;
  retryAfterSeconds: number;
  backend: 'REDIS' | 'IN_MEMORY' | 'DEGRADED_LOCAL';
}

export class RateLimitConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RateLimitConfigError';
  }
}

const DEFAULT_WINDOW_SECONDS = 60;
const DEFAULT_PUBLIC_MAX = 60;
const DEFAULT_HISTORY_MAX = 30;
const DEFAULT_MAX_IN_MEMORY_KEYS = 5000;
const DEGRADED_LOCAL_MAX_CAP = 20;

interface LocalWindowEntry {
  count: number;
  expiresAtMs: number;
}

export function validateRateLimitConfig(config: RateLimitConfig): void {
  if (
    typeof config.windowSeconds !== 'number' ||
    !Number.isFinite(config.windowSeconds) ||
    config.windowSeconds <= 0 ||
    config.windowSeconds > 86_400
  ) {
    throw new RateLimitConfigError(
      `Invalid rate limit windowSeconds: ${String(config.windowSeconds)}`
    );
  }
  if (
    typeof config.maxRequests !== 'number' ||
    !Number.isFinite(config.maxRequests) ||
    config.maxRequests <= 0 ||
    config.maxRequests > 100_000
  ) {
    throw new RateLimitConfigError(
      `Invalid rate limit maxRequests: ${String(config.maxRequests)}`
    );
  }
}

export function resolveConfiguredLimit(envVarName: string, fallback: number): number {
  const raw = process.env[envVarName];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

export function resolveMaxInMemoryKeys(): number {
  const raw = process.env.RATE_LIMIT_MAX_IN_MEMORY_KEYS;
  if (!raw) return DEFAULT_MAX_IN_MEMORY_KEYS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 10 || parsed > 100_000) {
    return DEFAULT_MAX_IN_MEMORY_KEYS;
  }
  return parsed;
}

export function getPublicPriceRateLimitConfig(): RateLimitConfig {
  return {
    windowSeconds: resolveConfiguredLimit('RATE_LIMIT_WINDOW_SECONDS', DEFAULT_WINDOW_SECONDS),
    maxRequests: resolveConfiguredLimit('RATE_LIMIT_PUBLIC_MAX', DEFAULT_PUBLIC_MAX),
    keyPrefix: 'rl:prices:public',
  };
}

export function getHistoryPriceRateLimitConfig(): RateLimitConfig {
  return {
    windowSeconds: resolveConfiguredLimit('RATE_LIMIT_WINDOW_SECONDS', DEFAULT_WINDOW_SECONDS),
    maxRequests: resolveConfiguredLimit('RATE_LIMIT_HISTORY_MAX', DEFAULT_HISTORY_MAX),
    keyPrefix: 'rl:prices:history',
  };
}

function constantTimeSecretEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function isValidIpToken(value: string): boolean {
  if (!value || value.length > 64) return false;
  return /^[a-fA-F0-9.:]+$/.test(value);
}

/**
 * Extracts client IP strictly according to the configured trusted proxy chain.
 * Never trusts arbitrary client-supplied CF-Connecting-IP or leftmost X-Forwarded-For.
 */
export function extractClientIdentifier(
  request: NextRequest,
  options?: {
    trustedProxyProvider?: TrustedProxyProvider;
    trustedProxyHops?: number;
    cloudflareOriginSecret?: string;
  }
): string {
  const provider = (
    options?.trustedProxyProvider ??
    (process.env.TRUSTED_PROXY_PROVIDER?.trim().toLowerCase() as TrustedProxyProvider | undefined) ??
    'none'
  );

  if (provider === 'cloudflare') {
    const originSecret = (
      options?.cloudflareOriginSecret ??
      process.env.CLOUDFLARE_ORIGIN_SECRET ??
      ''
    ).trim();
    if (!originSecret) {
      recordMonitoringEvent('internal_auth_failure', 'warn', {
        code: 'CLOUDFLARE_ORIGIN_SECRET_MISSING',
        message: 'Cloudflare trusted proxy mode enabled without CLOUDFLARE_ORIGIN_SECRET; failing closed',
      });
      return 'untrusted-proxy-bucket';
    }

    const providedOriginSecret = request.headers.get('x-origin-verify')?.trim() ?? '';
    if (!providedOriginSecret || !constantTimeSecretEqual(providedOriginSecret, originSecret)) {
      return 'untrusted-proxy-bucket';
    }

    const cfIp = request.headers.get('cf-connecting-ip')?.trim();
    if (cfIp && isValidIpToken(cfIp)) {
      return cfIp;
    }
    return 'untrusted-proxy-bucket';
  }

  if (provider === 'railway' || provider === 'reverse_proxy') {
    const parsedHops =
      options?.trustedProxyHops ??
      Number.parseInt(process.env.TRUSTED_PROXY_HOPS || '1', 10);
    if (!Number.isFinite(parsedHops) || parsedHops < 1) {
      return 'untrusted-proxy-bucket';
    }
    const hops = Math.floor(parsedHops);
    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor) {
      const parts = forwardedFor
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (parts.length > 0) {
        const idx = Math.max(0, parts.length - hops);
        const candidate = parts[idx];
        if (candidate && isValidIpToken(candidate)) {
          return candidate;
        }
      }
    }
    return 'untrusted-proxy-bucket';
  }

  const runtimeIp = (request as NextRequest & { ip?: string }).ip?.trim();
  if (runtimeIp && isValidIpToken(runtimeIp)) {
    return runtimeIp;
  }

  return 'untrusted-proxy-bucket';
}

export class RateLimiter {
  private readonly explicitCache?: ISharedCacheAdapter;
  private readonly localFallback = new Map<string, LocalWindowEntry>();
  private readonly explicitMaxInMemoryKeys?: number;

  constructor(cacheAdapter?: ISharedCacheAdapter, maxInMemoryKeys?: number) {
    this.explicitCache = cacheAdapter;
    this.explicitMaxInMemoryKeys = maxInMemoryKeys;
  }

  private get maxInMemoryKeys(): number {
    return this.explicitMaxInMemoryKeys ?? resolveMaxInMemoryKeys();
  }

  private get cache(): ISharedCacheAdapter {
    return this.explicitCache ?? getCacheAdapter();
  }

  private checkBoundedLocal(
    key: string,
    config: RateLimitConfig
  ): { count: number; ttlSeconds: number } {
    const now = Date.now();
    const maxKeys = this.maxInMemoryKeys;
    const existing = this.localFallback.get(key);

    if (!existing || now > existing.expiresAtMs) {
      if (existing) {
        this.localFallback.delete(key);
      }
      if (this.localFallback.size >= maxKeys) {
        for (const [k, v] of this.localFallback.entries()) {
          if (now > v.expiresAtMs) {
            this.localFallback.delete(k);
          }
          if (this.localFallback.size < maxKeys) break;
        }
        if (this.localFallback.size >= maxKeys) {
          const oldestKey = this.localFallback.keys().next().value;
          if (oldestKey !== undefined) {
            this.localFallback.delete(oldestKey);
          }
        }
      }

      this.localFallback.set(key, {
        count: 1,
        expiresAtMs: now + config.windowSeconds * 1000,
      });
      return { count: 1, ttlSeconds: config.windowSeconds };
    }

    existing.count += 1;
    const ttlSeconds = Math.max(1, Math.ceil((existing.expiresAtMs - now) / 1000));
    return { count: existing.count, ttlSeconds };
  }

  get localFallbackSize(): number {
    return this.localFallback.size;
  }

  clearLocalFallback(): void {
    this.localFallback.clear();
  }

  async checkLimit(identifier: string, config: RateLimitConfig): Promise<RateLimitResult> {
    validateRateLimitConfig(config);

    const env = resolveCurrentEnvironment();
    const prefix = config.keyPrefix ?? 'rl:default';
    const cleanId = identifier.replace(/[^a-zA-Z0-9.:_-]/g, '_').slice(0, 64);
    const key = buildIsolatedCacheKey(env, `${prefix}:${cleanId}`);
    const nowEpoch = Math.floor(Date.now() / 1000);

    if (this.cache instanceof RedisCacheAdapter) {
      const redisRes = await this.cache.incrementWithWindow(key, config.windowSeconds);
      if (redisRes !== null) {
        const remaining = Math.max(0, config.maxRequests - redisRes.count);
        const allowed = redisRes.count <= config.maxRequests;
        return {
          allowed,
          limit: config.maxRequests,
          remaining,
          resetAtEpochSeconds: nowEpoch + redisRes.ttlSeconds,
          retryAfterSeconds: allowed ? 0 : redisRes.ttlSeconds,
          backend: 'REDIS',
        };
      }

      const degradedMax = Math.min(config.maxRequests, DEGRADED_LOCAL_MAX_CAP);
      const localRes = this.checkBoundedLocal(key, {
        ...config,
        maxRequests: degradedMax,
      });
      const remaining = Math.max(0, degradedMax - localRes.count);
      const allowed = localRes.count <= degradedMax;

      recordMonitoringEvent('redis_unavailable', 'warn', {
        code: 'RATE_LIMIT_REDIS_UNAVAILABLE',
        message: 'Redis unavailable during rate limit check; using bounded local fallback',
      });

      return {
        allowed,
        limit: degradedMax,
        remaining,
        resetAtEpochSeconds: nowEpoch + localRes.ttlSeconds,
        retryAfterSeconds: allowed ? 0 : localRes.ttlSeconds,
        backend: 'DEGRADED_LOCAL',
      };
    }

    if (env === 'PRODUCTION') {
      recordMonitoringEvent('redis_unavailable', 'warn', {
        code: 'PROD_IN_MEMORY_RATE_LIMIT',
        message: 'Production running without RedisCacheAdapter; enforcing bounded local rate limit',
      });
    }

    if (this.cache instanceof InMemoryCacheAdapter) {
      const memRes = await this.cache.incrementWithWindow(
        key,
        config.windowSeconds,
        this.maxInMemoryKeys
      );
      const remaining = Math.max(0, config.maxRequests - memRes.count);
      const allowed = memRes.count <= config.maxRequests;
      return {
        allowed,
        limit: config.maxRequests,
        remaining,
        resetAtEpochSeconds: nowEpoch + memRes.ttlSeconds,
        retryAfterSeconds: allowed ? 0 : memRes.ttlSeconds,
        backend: 'IN_MEMORY',
      };
    }

    const localRes = this.checkBoundedLocal(key, config);
    const remaining = Math.max(0, config.maxRequests - localRes.count);
    const allowed = localRes.count <= config.maxRequests;
    return {
      allowed,
      limit: config.maxRequests,
      remaining,
      resetAtEpochSeconds: nowEpoch + localRes.ttlSeconds,
      retryAfterSeconds: allowed ? 0 : localRes.ttlSeconds,
      backend: 'IN_MEMORY',
    };
  }
}

export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(result.resetAtEpochSeconds),
  };

  if (!result.allowed && result.retryAfterSeconds > 0) {
    headers['Retry-After'] = String(result.retryAfterSeconds);
  }

  return headers;
}

let defaultRateLimiterInstance: RateLimiter | null = null;

/**
 * Process-scoped shared RateLimiter singleton.
 * Ensures DEGRADED_LOCAL in-memory fallback state persists across HTTP requests
 * within a single application instance (not shared across multiple Railway replicas).
 */
export function getDefaultRateLimiter(): RateLimiter {
  if (!defaultRateLimiterInstance) {
    defaultRateLimiterInstance = new RateLimiter();
  }
  return defaultRateLimiterInstance;
}

export function resetDefaultRateLimiter(): void {
  if (defaultRateLimiterInstance) {
    defaultRateLimiterInstance.clearLocalFallback();
  }
  defaultRateLimiterInstance = null;
}

export async function enforceApiRateLimit(
  request: NextRequest,
  config: RateLimitConfig,
  limiter: RateLimiter = getDefaultRateLimiter()
): Promise<{ response?: NextResponse; headers: Record<string, string>; result: RateLimitResult }> {
  const clientId = extractClientIdentifier(request);
  const result = await limiter.checkLimit(clientId, config);
  const headers = buildRateLimitHeaders(result);

  if (!result.allowed) {
    recordMonitoringEvent('rate_limit_rejected', 'warn', {
      route: new URL(request.url).pathname,
      code: 'RATE_LIMIT_EXCEEDED',
      message: `Rate limit exceeded (${result.limit}/${config.windowSeconds}s)`,
    });

    return {
      headers,
      result,
      response: NextResponse.json(
        {
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many requests. Please retry shortly.',
          },
        },
        {
          status: 429,
          headers: {
            ...headers,
            'Cache-Control': 'no-store',
          },
        }
      ),
    };
  }

  return { headers, result };
}
