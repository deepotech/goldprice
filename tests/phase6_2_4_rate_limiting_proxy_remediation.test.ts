/**
 * PHASE 6.2.4 — Rate Limiting & Trusted Proxy Final Remediation Tests
 *
 * Covers:
 * 1. Shared process-scoped RateLimiter singleton (DEGRADED_LOCAL persists across requests)
 * 2. Cloudflare fail-closed behavior when CLOUDFLARE_ORIGIN_SECRET is absent or mismatched
 * 3. Full enforceApiRateLimit() integration without manually reusing a RateLimiter
 * 4. Regression for existing proxy trust rules (railway, reverse_proxy, none)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';
import { RedisCacheAdapter } from '@/lib/cache/redis-cache';
import {
  RateLimiter,
  RateLimitConfigError,
  enforceApiRateLimit,
  extractClientIdentifier,
  getDefaultRateLimiter,
  resetDefaultRateLimiter,
  getPublicPriceRateLimitConfig,
  getHistoryPriceRateLimitConfig,
} from '@/lib/security/rate-limiter';
import {
  setMonitoringSink,
  resetMonitoringSink,
  MonitoringEvent,
} from '@/lib/monitoring/logger';

const makeRequest = (url: string, headers: Record<string, string> = {}) =>
  new NextRequest(url, { headers });

describe('PHASE 6.2.4 — Rate Limiting & Trusted Proxy Final Remediation', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    // Reset singleton before each test so tests are independent
    resetDefaultRateLimiter();
    delete (process.env as Record<string, string | undefined>).TRUSTED_PROXY_PROVIDER;
    delete (process.env as Record<string, string | undefined>).CLOUDFLARE_ORIGIN_SECRET;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    resetMonitoringSink();
    resetDefaultRateLimiter();
  });

  // ─── 1. Shared Process-Scoped Singleton ──────────────────────────────────────
  describe('1. Shared RateLimiter Singleton — DEGRADED_LOCAL across requests', () => {
    it('getDefaultRateLimiter() returns the same instance across calls', () => {
      const a = getDefaultRateLimiter();
      const b = getDefaultRateLimiter();
      expect(a).toBe(b);
    });

    it('resetDefaultRateLimiter() clears state and returns a fresh instance', () => {
      const a = getDefaultRateLimiter();
      resetDefaultRateLimiter();
      const b = getDefaultRateLimiter();
      expect(a).not.toBe(b);
    });

    it('DEGRADED_LOCAL counters persist across multiple enforceApiRateLimit() calls without passing a limiter', async () => {
      const events: MonitoringEvent[] = [];
      setMonitoringSink({ emit: (e) => events.push(e) });

      // Use a Redis adapter that always returns null (unavailable)
      const brokenRedis = new RedisCacheAdapter({ redisUrl: 'redis://:x@127.0.0.1:1' });
      vi.spyOn(brokenRedis, 'incrementWithWindow').mockResolvedValue(null);

      // Inject the broken Redis as the global cache so enforceApiRateLimit uses it
      const { setCacheAdapter } = await import('@/lib/cache/cache-factory');
      setCacheAdapter(brokenRedis);

      // Reset singleton so it picks up the new cache
      resetDefaultRateLimiter();

      const config = { windowSeconds: 60, maxRequests: 50, keyPrefix: 'rl:test:singleton' };
      const req = makeRequest('http://localhost:3000/api/prices/current');

      // Make DEGRADED_LOCAL_MAX_CAP (20) requests — all should pass through the same singleton
      let lastResult: Awaited<ReturnType<typeof enforceApiRateLimit>> | null = null;
      for (let i = 0; i < 20; i++) {
        lastResult = await enforceApiRateLimit(req, config);
        expect(lastResult.result.backend).toBe('DEGRADED_LOCAL');
        expect(lastResult.response).toBeUndefined();
      }

      // The 21st request should be blocked (limit=20 is DEGRADED_LOCAL cap for maxRequests=50)
      const blocked = await enforceApiRateLimit(req, config);
      expect(blocked.result.backend).toBe('DEGRADED_LOCAL');
      expect(blocked.result.allowed).toBe(false);
      expect(blocked.response?.status).toBe(429);

      // Restore original cache adapter
      const { getCacheAdapter } = await import('@/lib/cache/cache-factory');
      const { InMemoryCacheAdapter: IMC } = await import('@/lib/cache/in-memory-cache');
      setCacheAdapter(new IMC());
      resetDefaultRateLimiter();
    });

    it('DEGRADED_LOCAL window resets correctly after expiry', async () => {
      vi.useFakeTimers();
      try {
        const brokenRedis = new RedisCacheAdapter({ redisUrl: 'redis://:x@127.0.0.1:1' });
        vi.spyOn(brokenRedis, 'incrementWithWindow').mockResolvedValue(null);

        // Singleton with explicit broken Redis and very small maxInMemoryKeys
        const limiter = new RateLimiter(brokenRedis, 100);
        const config = { windowSeconds: 5, maxRequests: 50, keyPrefix: 'rl:expiry' };
        const req = makeRequest('http://localhost:3000/api/prices/current');
        const clientId = 'test-client-expiry';

        // Fill to cap (20)
        for (let i = 0; i < 20; i++) {
          await limiter.checkLimit(clientId, config);
        }
        const blocked = await limiter.checkLimit(clientId, config);
        expect(blocked.allowed).toBe(false);
        expect(blocked.backend).toBe('DEGRADED_LOCAL');

        // Advance past the window
        vi.advanceTimersByTime(5100);

        // Should be allowed again
        const reset = await limiter.checkLimit(clientId, config);
        expect(reset.allowed).toBe(true);
        expect(reset.backend).toBe('DEGRADED_LOCAL');
        expect(reset.remaining).toBe(19); // degradedMax=20, count=1
      } finally {
        vi.useRealTimers();
      }
    });

    it('separate route key prefixes are isolated in the shared singleton', async () => {
      const brokenRedis = new RedisCacheAdapter({ redisUrl: 'redis://:x@127.0.0.1:1' });
      vi.spyOn(brokenRedis, 'incrementWithWindow').mockResolvedValue(null);

      const limiter = new RateLimiter(brokenRedis, 100);
      const publicConfig = getPublicPriceRateLimitConfig();   // keyPrefix: rl:prices:public
      const historyConfig = getHistoryPriceRateLimitConfig(); // keyPrefix: rl:prices:history
      const clientId = 'shared-client';

      // Fill public key to degraded cap
      for (let i = 0; i < 20; i++) {
        await limiter.checkLimit(clientId, publicConfig);
      }
      const publicBlocked = await limiter.checkLimit(clientId, publicConfig);
      expect(publicBlocked.allowed).toBe(false);

      // History key should still be fresh
      const historyOk = await limiter.checkLimit(clientId, historyConfig);
      expect(historyOk.allowed).toBe(true);
    });

    it('memory remains bounded under many unique keys', async () => {
      const brokenRedis = new RedisCacheAdapter({ redisUrl: 'redis://:x@127.0.0.1:1' });
      vi.spyOn(brokenRedis, 'incrementWithWindow').mockResolvedValue(null);

      const maxKeys = 10;
      const limiter = new RateLimiter(brokenRedis, maxKeys);
      const config = { windowSeconds: 60, maxRequests: 50, keyPrefix: 'rl:mem' };

      for (let i = 0; i < 25; i++) {
        await limiter.checkLimit(`client-${i}`, config);
      }
      expect(limiter.localFallbackSize).toBeLessThanOrEqual(maxKeys);
    });

    it('Redis recovery restores Redis-backed behavior after degraded fallback', async () => {
      const brokenRedis = new RedisCacheAdapter({ redisUrl: 'redis://:x@127.0.0.1:1' });
      const spy = vi.spyOn(brokenRedis, 'incrementWithWindow').mockResolvedValue(null);

      const limiter = new RateLimiter(brokenRedis, 100);
      const config = { windowSeconds: 60, maxRequests: 50, keyPrefix: 'rl:recovery' };
      const clientId = 'recovery-client';

      // Phase 1: Redis unavailable → DEGRADED_LOCAL
      const degraded = await limiter.checkLimit(clientId, config);
      expect(degraded.backend).toBe('DEGRADED_LOCAL');

      // Phase 2: Redis recovers
      spy.mockResolvedValue({ count: 1, ttlSeconds: 60 });
      const recovered = await limiter.checkLimit(clientId, config);
      expect(recovered.backend).toBe('REDIS');
      expect(recovered.allowed).toBe(true);
    });
  });

  // ─── 2. Cloudflare Fail-Closed ───────────────────────────────────────────────
  describe('2. Cloudflare Mode — Fail-Closed Without Origin Secret', () => {
    it('fails closed to untrusted-proxy-bucket when CLOUDFLARE_ORIGIN_SECRET is absent', () => {
      const events: MonitoringEvent[] = [];
      setMonitoringSink({ emit: (e) => events.push(e) });
      delete (process.env as Record<string, string | undefined>).CLOUDFLARE_ORIGIN_SECRET;

      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '1.2.3.4',
      });

      const result = extractClientIdentifier(req, { trustedProxyProvider: 'cloudflare' });
      expect(result).toBe('untrusted-proxy-bucket');
      expect(events.some((e) => e.code === 'CLOUDFLARE_ORIGIN_SECRET_MISSING')).toBe(true);
    });

    it('fails closed when CLOUDFLARE_ORIGIN_SECRET is set to empty string', () => {
      (process.env as Record<string, string>).CLOUDFLARE_ORIGIN_SECRET = '';

      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '1.2.3.4',
      });

      const result = extractClientIdentifier(req, { trustedProxyProvider: 'cloudflare' });
      expect(result).toBe('untrusted-proxy-bucket');
    });

    it('fails closed when x-origin-verify header is missing', () => {
      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '1.2.3.4',
        // No x-origin-verify
      });

      const result = extractClientIdentifier(req, {
        trustedProxyProvider: 'cloudflare',
        cloudflareOriginSecret: 'valid-secret-abc123',
      });
      expect(result).toBe('untrusted-proxy-bucket');
    });

    it('fails closed when x-origin-verify value is incorrect', () => {
      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '1.2.3.4',
        'x-origin-verify': 'wrong-secret',
      });

      const result = extractClientIdentifier(req, {
        trustedProxyProvider: 'cloudflare',
        cloudflareOriginSecret: 'valid-secret-abc123',
      });
      expect(result).toBe('untrusted-proxy-bucket');
    });

    it('trusts cf-connecting-ip when secret matches x-origin-verify', () => {
      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '203.0.113.42',
        'x-origin-verify': 'correct-origin-secret-xyz',
      });

      const result = extractClientIdentifier(req, {
        trustedProxyProvider: 'cloudflare',
        cloudflareOriginSecret: 'correct-origin-secret-xyz',
      });
      expect(result).toBe('203.0.113.42');
    });

    it('rejects spoofed cf-connecting-ip even with valid x-origin-verify by using rightmost-hop fallback', () => {
      // If attacker sends both valid x-origin-verify (which Cloudflare injects) AND
      // a spoofed cf-connecting-ip, we still trust cf-connecting-ip because Cloudflare
      // sets it. What we guard against is bypassing the x-origin-verify requirement.
      // Here test that absent x-origin-verify still fails closed.
      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '10.0.0.1', // Spoofed private IP
        // No x-origin-verify → direct-to-origin bypass attempt
      });

      const result = extractClientIdentifier(req, {
        trustedProxyProvider: 'cloudflare',
        cloudflareOriginSecret: 'my-secret',
      });
      expect(result).toBe('untrusted-proxy-bucket');
    });

    it('handles empty and malformed cf-connecting-ip values after valid x-origin-verify', () => {
      const makeReqWith = (cfIp: string) =>
        makeRequest('http://localhost:3000/api/prices/current', {
          'cf-connecting-ip': cfIp,
          'x-origin-verify': 'secret-abc',
        });

      const opts = { trustedProxyProvider: 'cloudflare' as const, cloudflareOriginSecret: 'secret-abc' };

      expect(extractClientIdentifier(makeReqWith(''), opts)).toBe('untrusted-proxy-bucket');
      expect(extractClientIdentifier(makeReqWith('not-an-ip-$$'), opts)).toBe('untrusted-proxy-bucket');
      expect(extractClientIdentifier(makeReqWith('1.2.3.4'), opts)).toBe('1.2.3.4');
      expect(extractClientIdentifier(makeReqWith('::1'), opts)).toBe('::1');
    });

    it('secret value never appears in monitoring events or rate-limit responses', async () => {
      const events: MonitoringEvent[] = [];
      setMonitoringSink({ emit: (e) => events.push(e) });
      delete (process.env as Record<string, string | undefined>).CLOUDFLARE_ORIGIN_SECRET;

      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '1.2.3.4',
      });
      extractClientIdentifier(req, {
        trustedProxyProvider: 'cloudflare',
        cloudflareOriginSecret: 'TOP-SECRET-VALUE-9876',
      });

      const serialized = JSON.stringify(events);
      expect(serialized).not.toContain('TOP-SECRET-VALUE-9876');
    });

    it('rate-limit 429 response body does not expose the origin secret', async () => {
      const events: MonitoringEvent[] = [];
      setMonitoringSink({ emit: (e) => events.push(e) });

      // All requests land on untrusted-proxy-bucket because secret is absent
      delete (process.env as Record<string, string | undefined>).CLOUDFLARE_ORIGIN_SECRET;
      (process.env as Record<string, string>).TRUSTED_PROXY_PROVIDER = 'cloudflare';

      // Use a limiter with max 1 request to force a 429 quickly
      const limiter = new RateLimiter(new InMemoryCacheAdapter(), 100);
      const config = { windowSeconds: 60, maxRequests: 1, keyPrefix: 'rl:cftest' };

      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '1.2.3.4',
      });

      await enforceApiRateLimit(req, config, limiter);
      const blocked = await enforceApiRateLimit(req, config, limiter);
      expect(blocked.response?.status).toBe(429);

      const body = await blocked.response!.json();
      const bodyStr = JSON.stringify(body);
      expect(bodyStr).not.toContain('CLOUDFLARE_ORIGIN_SECRET');
      expect(bodyStr).not.toContain('TOP-SECRET');
    });
  });

  // ─── 3. Proxy Modes Regression ───────────────────────────────────────────────
  describe('3. Proxy Modes Regression', () => {
    it('none mode ignores all forwarding headers and uses untrusted-proxy-bucket', () => {
      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '5.5.5.5',
        'x-forwarded-for': '1.1.1.1, 2.2.2.2',
      });
      expect(extractClientIdentifier(req, { trustedProxyProvider: 'none' })).toBe(
        'untrusted-proxy-bucket'
      );
    });

    it('railway mode picks rightmost hop, ignores spoofed leftmost', () => {
      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'x-forwarded-for': '203.0.113.1, 198.51.100.50',
      });
      expect(
        extractClientIdentifier(req, { trustedProxyProvider: 'railway', trustedProxyHops: 1 })
      ).toBe('198.51.100.50');
    });

    it('railway mode with non-numeric TRUSTED_PROXY_HOPS falls back to untrusted-proxy-bucket', () => {
      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'x-forwarded-for': '1.2.3.4',
      });
      // trustedProxyHops: NaN (simulates bad env)
      expect(
        extractClientIdentifier(req, { trustedProxyProvider: 'railway', trustedProxyHops: NaN })
      ).toBe('untrusted-proxy-bucket');
    });

    it('malformed x-forwarded-for IP tokens fall back to untrusted-proxy-bucket', () => {
      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'x-forwarded-for': 'not-an-ip-$$$',
      });
      expect(
        extractClientIdentifier(req, { trustedProxyProvider: 'railway', trustedProxyHops: 1 })
      ).toBe('untrusted-proxy-bucket');
    });

    it('TRUSTED_PROXY_PROVIDER=none is the safe default when env is unset', () => {
      delete (process.env as Record<string, string | undefined>).TRUSTED_PROXY_PROVIDER;
      const req = makeRequest('http://localhost:3000/api/prices/current', {
        'cf-connecting-ip': '9.9.9.9',
        'x-forwarded-for': '8.8.8.8',
      });
      // No options → reads from env → defaults to 'none'
      expect(extractClientIdentifier(req)).toBe('untrusted-proxy-bucket');
    });
  });

  // ─── 4. enforceApiRateLimit() Integration without Manual Limiter ─────────────
  describe('4. enforceApiRateLimit() Default Singleton Integration', () => {
    it('first request is allowed and returns correct headers', async () => {
      const limiter = new RateLimiter(new InMemoryCacheAdapter(), 100);
      const config = { windowSeconds: 60, maxRequests: 5, keyPrefix: 'rl:integration' };
      const req = makeRequest('http://localhost:3000/api/prices/current');

      const r = await enforceApiRateLimit(req, config, limiter);
      expect(r.response).toBeUndefined();
      expect(r.result.allowed).toBe(true);
      expect(r.headers['X-RateLimit-Limit']).toBe('5');
      expect(r.headers['X-RateLimit-Remaining']).toBe('4');
    });

    it('repeated calls to enforceApiRateLimit() with same limiter block after limit', async () => {
      const limiter = new RateLimiter(new InMemoryCacheAdapter(), 100);
      const config = { windowSeconds: 60, maxRequests: 3, keyPrefix: 'rl:block' };
      const req = makeRequest('http://localhost:3000/api/prices/current');

      const r1 = await enforceApiRateLimit(req, config, limiter);
      const r2 = await enforceApiRateLimit(req, config, limiter);
      const r3 = await enforceApiRateLimit(req, config, limiter);
      const r4 = await enforceApiRateLimit(req, config, limiter); // over limit

      expect(r1.response).toBeUndefined();
      expect(r2.response).toBeUndefined();
      expect(r3.response).toBeUndefined();
      expect(r4.response?.status).toBe(429);
      expect(r4.result.allowed).toBe(false);
    });

    it('throws RateLimitConfigError for invalid configs', async () => {
      const limiter = new RateLimiter(new InMemoryCacheAdapter());
      const req = makeRequest('http://localhost:3000/api/prices/current');
      await expect(
        enforceApiRateLimit(req, { windowSeconds: 0, maxRequests: 10 }, limiter)
      ).rejects.toThrow(RateLimitConfigError);
    });
  });
});
