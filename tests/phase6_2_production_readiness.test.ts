import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';
import { RedisCacheAdapter } from '@/lib/cache/redis-cache';
import {
  RateLimiter,
  RateLimitConfigError,
  enforceApiRateLimit,
  buildRateLimitHeaders,
  extractClientIdentifier,
} from '@/lib/security/rate-limiter';
import {
  generateCspNonce,
  shouldEnableHsts,
  buildHtmlContentSecurityPolicy,
  buildApiContentSecurityPolicy,
  buildSecurityHeaders,
} from '@/lib/security/headers';
import { middleware } from '@/middleware';
import {
  CronRefreshService,
  verifyCronAuthorization,
} from '@/domain/ingestion/cron-refresh.service';
import { GET as getCronRefresh, POST as postCronRefresh } from '@/app/api/cron/refresh/route';
import {
  recordMonitoringEvent,
  sanitizeLogString,
  sanitizeMonitoringFields,
  setMonitoringSink,
  resetMonitoringSink,
  MonitoringEvent,
} from '@/lib/monitoring/logger';
import { PricingService } from '@/domain/pricing/pricing-service';
import { GoldApiComProvider } from '@/providers/gold-api-com.provider';
import { FxService } from '@/domain/fx/fx-service';
import { ExchangeRateApiProvider } from '@/providers/exchangerate-api.provider';
import { InMemoryPriceSnapshotRepository } from '@/domain/snapshot/in-memory-price-snapshot-repository';
import { InMemoryPriceHistoryRepository } from '@/domain/history/price-history-repository';
import { InMemoryAnomalyAuditRepository } from '@/domain/anomaly/in-memory-anomaly-repository';
import { InMemoryProviderHealthRepository } from '@/domain/monitoring/in-memory-provider-health-repository';

describe('PHASE 6.2 — Production Code & CI Readiness', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    resetMonitoringSink();
  });

  // ─── 1. API Rate Limiting Tests ─────────────────────────────────────────────
  describe('1. API Rate Limiting', () => {
    it('allows requests within limits and returns accurate X-RateLimit-* headers', async () => {
      const cache = new InMemoryCacheAdapter();
      const limiter = new RateLimiter(cache);
      const config = { windowSeconds: 60, maxRequests: 3, keyPrefix: 'rl:test' };

      const r1 = await limiter.checkLimit('203.0.113.10', config);
      const r2 = await limiter.checkLimit('203.0.113.10', config);
      const r3 = await limiter.checkLimit('203.0.113.10', config);

      expect(r1.allowed).toBe(true);
      expect(r1.remaining).toBe(2);
      expect(r2.allowed).toBe(true);
      expect(r2.remaining).toBe(1);
      expect(r3.allowed).toBe(true);
      expect(r3.remaining).toBe(0);

      const headers = buildRateLimitHeaders(r3);
      expect(headers['X-RateLimit-Limit']).toBe('3');
      expect(headers['X-RateLimit-Remaining']).toBe('0');
      expect(Number(headers['X-RateLimit-Reset'])).toBeGreaterThan(0);
      expect(headers['Retry-After']).toBeUndefined();
    });

    it('rejects requests exceeding limits with HTTP 429 and Retry-After header', async () => {
      const cache = new InMemoryCacheAdapter();
      const limiter = new RateLimiter(cache);
      const config = { windowSeconds: 60, maxRequests: 2, keyPrefix: 'rl:test429' };
      const req = new NextRequest('http://localhost:3000/api/prices/current', {
        headers: { 'x-forwarded-for': '198.51.100.5' },
      });

      const ok1 = await enforceApiRateLimit(req, config, limiter);
      const ok2 = await enforceApiRateLimit(req, config, limiter);
      const blocked = await enforceApiRateLimit(req, config, limiter);

      expect(ok1.response).toBeUndefined();
      expect(ok2.response).toBeUndefined();
      expect(blocked.response).toBeDefined();
      expect(blocked.response?.status).toBe(429);
      expect(blocked.response?.headers.get('X-RateLimit-Limit')).toBe('2');
      expect(blocked.response?.headers.get('X-RateLimit-Remaining')).toBe('0');
      expect(Number(blocked.response?.headers.get('Retry-After'))).toBeGreaterThan(0);
    });

    it('resets the window after expiration', async () => {
      vi.useFakeTimers();
      try {
        const cache = new InMemoryCacheAdapter();
        const limiter = new RateLimiter(cache);
        const config = { windowSeconds: 5, maxRequests: 1, keyPrefix: 'rl:reset' };

        const first = await limiter.checkLimit('203.0.113.20', config);
        const blocked = await limiter.checkLimit('203.0.113.20', config);
        expect(first.allowed).toBe(true);
        expect(blocked.allowed).toBe(false);

        vi.advanceTimersByTime(5100);
        const afterReset = await limiter.checkLimit('203.0.113.20', config);
        expect(afterReset.allowed).toBe(true);
        expect(afterReset.remaining).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    });

    it('degrades gracefully when Redis is unavailable without leaking Redis URLs', async () => {
      const events: MonitoringEvent[] = [];
      setMonitoringSink({ emit: (e) => events.push(e) });

      const brokenRedis = new RedisCacheAdapter({ redisUrl: 'redis://:secretpass@127.0.0.1:1' });
      vi.spyOn(brokenRedis, 'incrementWithWindow').mockResolvedValue(null);

      const limiter = new RateLimiter(brokenRedis);
      const res = await limiter.checkLimit('203.0.113.30', {
        windowSeconds: 60,
        maxRequests: 10,
      });

      expect(res.allowed).toBe(true);
      expect(res.backend).toBe('DEGRADED_LOCAL');
      expect(res.limit).toBe(10);
      expect(events.some((e) => e.event === 'redis_unavailable')).toBe(true);
      expect(JSON.stringify(events)).not.toContain('secretpass');

      // Ensure degraded local limiter still blocks after exceeding limit (never unrestricted)
      const cap = 10;
      for (let i = 1; i < cap; i++) {
        const next = await limiter.checkLimit('203.0.113.30', { windowSeconds: 60, maxRequests: cap });
        expect(next.allowed).toBe(true);
      }
      const blocked = await limiter.checkLimit('203.0.113.30', { windowSeconds: 60, maxRequests: cap });
      expect(blocked.allowed).toBe(false);
      expect(blocked.backend).toBe('DEGRADED_LOCAL');
    });

    it('ignores spoofed CF-Connecting-IP and leftmost X-Forwarded-For under untrusted or Railway/Cloudflare rules', () => {
      const spoofedReq = new NextRequest('http://localhost:3000/api/prices/current', {
        headers: {
          'cf-connecting-ip': '198.51.100.200',
          'x-forwarded-for': '203.0.113.1, 198.51.100.50',
        },
      });

      // Default 'none' -> ignores client-supplied forwarding headers completely
      expect(extractClientIdentifier(spoofedReq, { trustedProxyProvider: 'none' })).toBe(
        'untrusted-proxy-bucket'
      );

      // Railway (1 trusted hop) -> takes rightmost hop (198.51.100.50), ignoring spoofed leftmost (203.0.113.1)
      expect(
        extractClientIdentifier(spoofedReq, {
          trustedProxyProvider: 'railway',
          trustedProxyHops: 1,
        })
      ).toBe('198.51.100.50');

      // Cloudflare with origin secret -> rejects request missing valid x-origin-verify
      expect(
        extractClientIdentifier(spoofedReq, {
          trustedProxyProvider: 'cloudflare',
          cloudflareOriginSecret: 'cf-origin-secret-123',
        })
      ).toBe('untrusted-proxy-bucket');

      // Cloudflare with matching x-origin-verify -> trusts cf-connecting-ip
      const verifiedCfReq = new NextRequest('http://localhost:3000/api/prices/current', {
        headers: {
          'cf-connecting-ip': '198.51.100.200',
          'x-origin-verify': 'cf-origin-secret-123',
        },
      });
      expect(
        extractClientIdentifier(verifiedCfReq, {
          trustedProxyProvider: 'cloudflare',
          cloudflareOriginSecret: 'cf-origin-secret-123',
        })
      ).toBe('198.51.100.200');

      // Malformed IP -> falls back to untrusted-proxy-bucket
      const malformedReq = new NextRequest('http://localhost:3000/api/prices/current', {
        headers: { 'x-forwarded-for': 'not-an-ip-$$$' },
      });
      expect(
        extractClientIdentifier(malformedReq, { trustedProxyProvider: 'railway' })
      ).toBe('untrusted-proxy-bucket');
    });

    it('enforces bounded key count in InMemoryCacheAdapter rate limiter', async () => {
      const cache = new InMemoryCacheAdapter();
      const limiter = new RateLimiter(cache, 10);
      const config = { windowSeconds: 60, maxRequests: 5, keyPrefix: 'rl:bounded' };

      for (let i = 0; i < 15; i++) {
        await limiter.checkLimit(`198.51.100.${i}`, config);
      }
      expect(cache.size).toBeLessThanOrEqual(10);
    });

    it('throws RateLimitConfigError on invalid configuration', async () => {
      const limiter = new RateLimiter(new InMemoryCacheAdapter());
      await expect(
        limiter.checkLimit('203.0.113.1', { windowSeconds: 0, maxRequests: 10 })
      ).rejects.toThrow(RateLimitConfigError);
      await expect(
        limiter.checkLimit('203.0.113.1', { windowSeconds: 60, maxRequests: -5 })
      ).rejects.toThrow(RateLimitConfigError);
    });

    it('handles concurrent requests accurately and ignores spoofed bypass headers', async () => {
      const cache = new InMemoryCacheAdapter();
      const limiter = new RateLimiter(cache);
      const config = { windowSeconds: 60, maxRequests: 5, keyPrefix: 'rl:concurrent' };

      const results = await Promise.all(
        Array.from({ length: 8 }, () => limiter.checkLimit('198.51.100.99', config))
      );

      expect(results.filter((r) => r.allowed).length).toBe(5);
      expect(results.filter((r) => !r.allowed).length).toBe(3);

      // Spoofed headers do not bypass rate limiting under trusted-proxy mode
      process.env.TRUSTED_PROXY_PROVIDER = 'railway';
      const spoofedReq = new NextRequest('http://localhost:3000/api/prices/current', {
        headers: {
          'x-forwarded-for': '198.51.100.99',
          'x-internal-bypass': 'true',
          'x-cron-bypass': '1',
        },
      });
      const spoofedResult = await enforceApiRateLimit(spoofedReq, config, limiter);
      expect(spoofedResult.response?.status).toBe(429);
    });
  });

  // ─── 2. Security Headers (HSTS & Nonce CSP) Tests ───────────────────────────
  describe('2. Security Headers — HSTS & Nonce CSP', () => {
    it('builds production HTML CSP with cryptographic nonce and zero unsafe-inline/unsafe-eval in script-src', () => {
      const nonce = generateCspNonce();
      const csp = buildHtmlContentSecurityPolicy({ nonce, isDevelopment: false });

      expect(csp).toContain(`'nonce-${nonce}'`);
      expect(csp).toContain("'strict-dynamic'");
      expect(csp).not.toContain("'unsafe-eval'");
      const scriptSrc = csp.split(';').find((d) => d.trim().startsWith('script-src')) ?? '';
      expect(scriptSrc).not.toContain("'unsafe-inline'");
    });

    it('locks down API responses with default-src none CSP', () => {
      const apiCsp = buildApiContentSecurityPolicy();
      expect(apiCsp).toContain("default-src 'none'");
      expect(apiCsp).toContain("frame-ancestors 'none'");
    });

    it('enables HSTS ONLY in production HTTPS environments without preload', () => {
      expect(
        shouldEnableHsts({
          appEnv: 'development',
          nodeEnv: 'development',
          forwardedProto: 'https',
        })
      ).toBe(false);

      expect(
        shouldEnableHsts({
          appEnv: 'staging',
          nodeEnv: 'production',
          forwardedProto: 'https',
        })
      ).toBe(false);

      expect(
        shouldEnableHsts({
          appEnv: 'production',
          nodeEnv: 'production',
          forwardedProto: 'http',
        })
      ).toBe(false);

      expect(
        shouldEnableHsts({
          appEnv: 'production',
          nodeEnv: 'production',
          forwardedProto: 'https',
        })
      ).toBe(true);

      const headers = buildSecurityHeaders({
        nonce: 'testnonce',
        isDevelopment: false,
        isProductionHttps: true,
        isApiRoute: false,
      });
      expect(headers['Strict-Transport-Security']).toBe('max-age=31536000; includeSubDomains');
      expect(headers['Strict-Transport-Security']).not.toContain('preload');
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
    });

    it('applies security headers via middleware for HTML and API routes', () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      process.env.APP_ENV = 'production';

      const htmlReq = new NextRequest('https://goldpriceplatform.com/sa', {
        headers: { 'x-forwarded-proto': 'https' },
      });
      const htmlRes = middleware(htmlReq);
      expect(htmlRes.headers.get('Content-Security-Policy')).toContain("'nonce-");
      expect(htmlRes.headers.get('Strict-Transport-Security')).toBe(
        'max-age=31536000; includeSubDomains'
      );

      const apiReq = new NextRequest('https://goldpriceplatform.com/api/prices/current', {
        headers: { 'x-forwarded-proto': 'https' },
      });
      const apiRes = middleware(apiReq);
      expect(apiRes.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    });
  });

  // ─── 3. Scheduled Ingestion (/api/cron/refresh) & Distributed Lock ──────────
  describe('3. Scheduled Ingestion Endpoint & Distributed Lock', () => {
    it('rejects missing, malformed, or invalid CRON_SECRET without leaking secret', async () => {
      process.env.CRON_SECRET = 'super-strong-cron-secret-value-12345';

      expect(verifyCronAuthorization(null).authorized).toBe(false);
      expect(verifyCronAuthorization('Basic abc').authorized).toBe(false);
      expect(verifyCronAuthorization('Bearer wrong-token').authorized).toBe(false);
      expect(verifyCronAuthorization('Bearer super-strong-cron-secret-value-12345').authorized).toBe(
        true
      );

      const unauthReq = new NextRequest('http://localhost:3000/api/cron/refresh', {
        method: 'POST',
        headers: { authorization: 'Bearer wrong-token' },
      });
      const res = await postCronRefresh(unauthReq);
      const body = await res.json();

      expect(res.status).toBe(401);
      expect(JSON.stringify(body)).not.toContain('super-strong-cron-secret-value-12345');
    });

    it('fails closed with 503 when CRON_SECRET is missing or too short', async () => {
      delete process.env.CRON_SECRET;
      const req = new NextRequest('http://localhost:3000/api/cron/refresh');
      const res = await getCronRefresh(req);
      expect(res.status).toBe(503);
    });

    it('prevents overlapping runs with ownership-aware lock release', async () => {
      const cache = new InMemoryCacheAdapter();
      const lockKey = 'test:cron:lock';

      const acquiredA = await cache.acquireLock(lockKey, 'owner-A', 30);
      const acquiredB = await cache.acquireLock(lockKey, 'owner-B', 30);
      expect(acquiredA).toBe(true);
      expect(acquiredB).toBe(false);

      // Owner B cannot release Owner A's lock
      const releasedByWrongOwner = await cache.releaseLock(lockKey, 'owner-B');
      expect(releasedByWrongOwner).toBe(false);
      expect(await cache.has(lockKey)).toBe(true);

      // Owner A can release its own lock
      const releasedByOwner = await cache.releaseLock(lockKey, 'owner-A');
      expect(releasedByOwner).toBe(true);
      expect(await cache.has(lockKey)).toBe(false);
    });

    it('runs controlled refresh when market is open, preserves allowsPermanentStorage=false, and skips if lock held', async () => {
      vi.useFakeTimers();
      // Wednesday 12:00 UTC -> global gold market OPEN
      vi.setSystemTime(new Date('2026-11-25T12:00:00.000Z'));

      try {
        process.env.GOLD_API_COM_API_KEY = 'test-gold-secret';
        const goldFetch = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            symbol: 'XAU',
            currency: 'USD',
            price: 2850,
            updatedAt: '2026-11-25T11:59:30.000Z',
          }),
        });
        const fxFetch = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            result: 'success',
            time_last_update_unix: Math.floor(new Date('2026-11-25T00:00:00.000Z').getTime() / 1000),
            time_next_update_unix: Math.floor(new Date('2026-11-26T00:00:00.000Z').getTime() / 1000),
            base_code: 'USD',
            rates: { SAR: 3.75 },
          }),
        });

        const cache = new InMemoryCacheAdapter();
        const snapshotRepo = new InMemoryPriceSnapshotRepository();
        const historyRepo = new InMemoryPriceHistoryRepository();
        const saveSnapshotSpy = vi.spyOn(snapshotRepo, 'saveSnapshot');
        const saveHistorySpy = vi.spyOn(historyRepo, 'saveRecord');

        const pricingService = new PricingService({
          primaryProvider: new GoldApiComProvider({ fetchFn: goldFetch as any }),
          cacheAdapter: cache,
          snapshotRepository: snapshotRepo,
          historyRepository: historyRepo,
          anomalyRepository: new InMemoryAnomalyAuditRepository(),
          providerHealthRepository: new InMemoryProviderHealthRepository(),
          fxService: new FxService({
            provider: new ExchangeRateApiProvider({ fetchFn: fxFetch as any }),
            cacheAdapter: cache,
          }),
        });

        const cronService = new CronRefreshService({ cacheAdapter: cache, pricingService });

        // Pre-hold lock -> skipped
        await cache.acquireLock('development:lock:cron:refresh:sa', 'other-worker', 30);
        const skippedRes = await cronService.runRefresh({ countryCode: 'SA' });
        expect(skippedRes.skipped).toBe(true);
        expect(skippedRes.skipReason).toBe('LOCK_ALREADY_HELD');
        await cache.releaseLock('development:lock:cron:refresh:sa', 'other-worker');

        // Normal execution -> refreshes and releases lock without permanent DB writes
        const res = await cronService.runRefresh({ countryCode: 'SA' });
        expect(res.success).toBe(true);
        expect(res.skipped).toBe(false);
        expect(res.goldRefreshed).toBe(true);
        expect(res.lockReleased).toBe(true);
        expect(res.fxStatus).not.toBe('LIVE');
        expect(saveSnapshotSpy).not.toHaveBeenCalled();
        expect(saveHistorySpy).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('respects weekend market closure: skips all with forceFx=false, refreshes FX ONLY with forceFx=true, and releases lock on failure', async () => {
      vi.useFakeTimers();
      // Saturday 12:00 UTC -> global gold market CLOSED
      vi.setSystemTime(new Date('2026-11-28T12:00:00.000Z'));

      try {
        process.env.GOLD_API_COM_API_KEY = 'test-gold-secret';
        const goldFetch = vi.fn();
        const fxFetch = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            result: 'success',
            time_last_update_unix: Math.floor(new Date('2026-11-28T00:00:00.000Z').getTime() / 1000),
            time_next_update_unix: Math.floor(new Date('2026-11-29T00:00:00.000Z').getTime() / 1000),
            base_code: 'USD',
            rates: { SAR: 3.75 },
          }),
        });

        const cache = new InMemoryCacheAdapter();
        const fxService = new FxService({
          provider: new ExchangeRateApiProvider({ fetchFn: fxFetch as any }),
          cacheAdapter: cache,
        });
        const pricingService = new PricingService({
          primaryProvider: new GoldApiComProvider({ fetchFn: goldFetch as any }),
          cacheAdapter: cache,
          snapshotRepository: new InMemoryPriceSnapshotRepository(),
          historyRepository: new InMemoryPriceHistoryRepository(),
          anomalyRepository: new InMemoryAnomalyAuditRepository(),
          providerHealthRepository: new InMemoryProviderHealthRepository(),
          fxService,
        });

        const cronService = new CronRefreshService({ cacheAdapter: cache, pricingService, fxService });

        // 1. Market closed + forceFx=false -> 0 gold calls, 0 FX calls, lock released
        const closedSkip = await cronService.runRefresh({ countryCode: 'SA', forceFx: false });
        expect(closedSkip.skipped).toBe(true);
        expect(closedSkip.skipReason).toBe('MARKET_CLOSED');
        expect(closedSkip.lockReleased).toBe(true);
        expect(goldFetch).toHaveBeenCalledTimes(0);
        expect(fxFetch).toHaveBeenCalledTimes(0);

        // 2. Market closed + forceFx=true -> 0 gold calls, 1 FX call, lock released
        const closedFxOnly = await cronService.runRefresh({ countryCode: 'SA', forceFx: true });
        expect(closedFxOnly.success).toBe(true);
        expect(closedFxOnly.skipped).toBe(false);
        expect(closedFxOnly.goldRefreshed).toBe(false);
        expect(closedFxOnly.fxRefreshed).toBe(true);
        expect(closedFxOnly.marketStatus).toBe('CLOSED');
        expect(closedFxOnly.fxStatus).not.toBe('LIVE');
        expect(closedFxOnly.lockReleased).toBe(true);
        expect(goldFetch).toHaveBeenCalledTimes(0);
        expect(fxFetch).toHaveBeenCalledTimes(1);

        // 3. Failure during refresh still releases lock
        vi.spyOn(fxService, 'getRate').mockRejectedValueOnce(new Error('Simulated FX crash'));
        const failRes = await cronService.runRefresh({ countryCode: 'SA', forceFx: true });
        expect(failRes.success).toBe(false);
        expect(failRes.lockReleased).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  // ─── 4. Monitoring & Secret Redaction Tests ─────────────────────────────────
  describe('4. Monitoring & Secret Redaction', () => {
    it('redacts connection strings, Bearer tokens, CRON_SECRET, and sensitive keys', () => {
      process.env.CRON_SECRET = 'my-secret-cron-token-xyz';
      const cleaned = sanitizeLogString(
        'Failed postgres://user:pass@db.example.com:5432/prod and rediss://:tok@upstash.io:6379 with Bearer abc.def.ghi and my-secret-cron-token-xyz'
      );

      expect(cleaned).not.toContain('pass@db.example.com');
      expect(cleaned).not.toContain('tok@upstash.io');
      expect(cleaned).not.toContain('abc.def.ghi');
      expect(cleaned).not.toContain('my-secret-cron-token-xyz');

      const fields = sanitizeMonitoringFields({
        authorization: 'Bearer secret123',
        database_url: 'postgresql://a:b@c:5432/d',
        provider: 'gold-api.com',
      });
      expect(fields.authorization).toBe('[REDACTED]');
      expect(fields.database_url).toBe('[REDACTED]');
      expect(fields.provider).toBe('gold-api.com');

      const emitted: MonitoringEvent[] = [];
      setMonitoringSink({ emit: (e) => emitted.push(e) });
      recordMonitoringEvent('gold_provider_failure', 'error', {
        provider: 'gold-api.com',
        message: 'Error with Bearer leakedtoken99',
      });
      expect(emitted[0].message).not.toContain('leakedtoken99');
    });

    it('recursively redacts nested objects, arrays, circular refs, Errors, and all env provider keys', () => {
      process.env.GOLD_API_COM_API_KEY = 'goldcom-secret-111';
      process.env.GOLDAPI_API_KEY = 'goldapiio-secret-222';
      process.env.METALS_API_KEY = 'metals-secret-333';
      process.env.EXCHANGERATE_API_KEY = 'exchangerate-secret-444';

      const circular: Record<string, unknown> = {
        nested: {
          apiKey: 'should-redact',
          items: [
            'raw goldcom-secret-111 and metals-secret-333',
            new Error('failed with goldapiio-secret-222 and exchangerate-secret-444'),
          ],
        },
        provider: 'gold-api.com',
        statusCode: 502,
      };
      circular.self = circular;

      const sanitized = sanitizeMonitoringFields(circular);
      const serialized = JSON.stringify(sanitized);

      expect(serialized).not.toContain('goldcom-secret-111');
      expect(serialized).not.toContain('goldapiio-secret-222');
      expect(serialized).not.toContain('metals-secret-333');
      expect(serialized).not.toContain('exchangerate-secret-444');
      expect(serialized).not.toContain('should-redact');
      expect(serialized).toContain('[CIRCULAR]');
      expect(sanitized.provider).toBe('gold-api.com');
      expect(sanitized.statusCode).toBe(502);
    });
  });
});
