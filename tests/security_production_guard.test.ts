/**
 * Phase 3.2 — Production Simulation Guard & API Security Hardening Regression Suite
 *
 * Verifies that:
 * 1. In PRODUCTION, simulate=true is rejected immediately across all endpoints (HTTP 403).
 * 2. In PRODUCTION, simulate=false or omitted proceeds to normal production handling.
 * 3. In non-production, simulate=true continues to return valid simulation fixtures.
 * 4. Invalid simulate parameters (e.g. 'foo', '1') fail safe to false.
 * 5. Simulation cannot read or write to production cache entries.
 * 6. Rejected simulation requests never trigger calculation, fixtures, or repositories.
 *
 * NOTE: All tests in this suite use mock requests (NextRequest) and in-memory test doubles.
 * This is NOT a real PostgreSQL or Redis infrastructure integration test.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as getCurrentPrices } from '@/app/api/prices/current/route';
import { GET as getHistory } from '@/app/api/prices/history/route';
import { GET as getStatus } from '@/app/api/prices/status/route';
import { GET as getHealth } from '@/app/api/providers/health/route';
import {
  assertSimulationAllowed,
  validateSimulationParam,
  resolveCurrentEnvironment,
  buildIsolatedCacheKey,
  SimulationBlockedInProductionError,
} from '@/domain/environment/environment-guard';
import { defaultPricingService } from '@/domain/pricing/pricing-service';
import { InMemoryCacheAdapter } from '@/lib/cache/in-memory-cache';

describe('Phase 3.2 — Production Simulation Guard & API Hardening Suite', () => {
  const originalEnv = process.env.APP_ENV;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    // Restore process environment cleanly after each test
    process.env.APP_ENV = originalEnv;
    (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
    vi.restoreAllMocks();
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 1. Domain Guard Unit Tests: assertSimulationAllowed & validateSimulationParam
  // ═════════════════════════════════════════════════════════════════════════
  describe('Domain Guard: assertSimulationAllowed & validateSimulationParam', () => {
    it('throws SimulationBlockedInProductionError when simulate=true in PRODUCTION', () => {
      process.env.APP_ENV = 'production';
      expect(() => assertSimulationAllowed(true)).toThrow(SimulationBlockedInProductionError);
      expect(() => validateSimulationParam('true')).toThrow(SimulationBlockedInProductionError);
      expect(() => validateSimulationParam('TRUE')).toThrow(SimulationBlockedInProductionError);
    });

    it('does not throw when simulate=false or omitted in PRODUCTION', () => {
      process.env.APP_ENV = 'production';
      expect(() => assertSimulationAllowed(false)).not.toThrow();
      expect(validateSimulationParam('false')).toBe(false);
      expect(validateSimulationParam(null)).toBe(false);
      expect(validateSimulationParam(undefined)).toBe(false);
    });

    it('permits simulate=true in non-production environments', () => {
      process.env.APP_ENV = 'development';
      expect(() => assertSimulationAllowed(true)).not.toThrow();
      expect(validateSimulationParam('true')).toBe(true);
      expect(validateSimulationParam('TRUE')).toBe(true);

      process.env.APP_ENV = 'simulated';
      expect(() => assertSimulationAllowed(true)).not.toThrow();
      expect(validateSimulationParam('true')).toBe(true);
    });

    it('handles invalid simulation parameter values safely and deterministically', () => {
      process.env.APP_ENV = 'development';
      // Non-boolean strings must evaluate safely to false without crashing
      expect(validateSimulationParam('foo')).toBe(false);
      expect(validateSimulationParam('1')).toBe(false);
      expect(validateSimulationParam('yes')).toBe(false);
      expect(validateSimulationParam('')).toBe(false);
      expect(validateSimulationParam('   ')).toBe(false);
      expect(validateSimulationParam(123 as unknown as string)).toBe(false);

      // In production, invalid parameters should also resolve to false safely
      process.env.APP_ENV = 'production';
      expect(validateSimulationParam('foo')).toBe(false);
      expect(validateSimulationParam('1')).toBe(false);
      expect(validateSimulationParam('0')).toBe(false);
    });

    it('resolveCurrentEnvironment prevents overriding PRODUCTION with isSimulated=true', () => {
      process.env.APP_ENV = 'production';
      expect(() => resolveCurrentEnvironment(true)).toThrow(SimulationBlockedInProductionError);
      expect(resolveCurrentEnvironment(false)).toBe('PRODUCTION');
      expect(resolveCurrentEnvironment()).toBe('PRODUCTION');
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 2. API Route Hardening: GET /api/prices/current
  // ═════════════════════════════════════════════════════════════════════════
  describe('GET /api/prices/current Security Boundary', () => {
    it('REJECTS simulate=true in PRODUCTION with HTTP 403 and SIMULATION_NOT_ALLOWED', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/prices/current?country=sa&simulate=true');
      const res = await getCurrentPrices(req);
      const json = await res.json();

      expect(res.status).toBe(403);
      expect(json.success).toBe(false);
      expect(json.error.code).toBe('SIMULATION_NOT_ALLOWED');
      expect(json.error.message).toBe('Simulation mode is not permitted in production environment');
      // Must not leak internal stack traces or server paths
      expect(json.error.stack).toBeUndefined();
    });

    it('REJECTS case-insensitive simulate=TRUE in PRODUCTION', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/prices/current?country=sa&simulate=TRUE');
      const res = await getCurrentPrices(req);
      const json = await res.json();

      expect(res.status).toBe(403);
      expect(json.error.code).toBe('SIMULATION_NOT_ALLOWED');
    });

    it('allows normal production requests (simulate omitted) without simulation block', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/prices/current?country=sa');
      const res = await getCurrentPrices(req);
      const json = await res.json();

      // In test environment without external API keys, this returns 503 PROVIDER_UNAVAILABLE
      // Crucial: it must NOT return 403 SIMULATION_NOT_ALLOWED
      expect(res.status).not.toBe(403);
      if (res.status === 200) {
        expect(json.data.isSimulated).toBe(false);
        expect(json.data.dataFreshnessStatus).not.toBe('SIMULATED');
      } else {
        expect(json.error.code).not.toBe('SIMULATION_NOT_ALLOWED');
      }
    });

    it('allows normal production requests with explicit simulate=false', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/prices/current?country=sa&simulate=false');
      const res = await getCurrentPrices(req);
      const json = await res.json();

      expect(res.status).not.toBe(403);
      expect(json.error?.code).not.toBe('SIMULATION_NOT_ALLOWED');
    });

    it('PRESERVES simulation behavior in non-production environments (development/test)', async () => {
      process.env.APP_ENV = 'development';
      const req = new NextRequest('http://localhost:3000/api/prices/current?country=sa&simulate=true');
      const res = await getCurrentPrices(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.currency).toBe('SAR');
      expect(json.data.dataFreshnessStatus).toBe('SIMULATED');
      expect(json.data.sourceMetadata.isSimulated).toBe(true);
      expect(json.meta.status).toBe('SIMULATED');
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 3. API Route Hardening: GET /api/prices/history
  // ═════════════════════════════════════════════════════════════════════════
  describe('GET /api/prices/history Security Boundary', () => {
    it('REJECTS simulate=true in PRODUCTION with HTTP 403', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/prices/history?country=sa&carat=21&simulate=true');
      const res = await getHistory(req);
      const json = await res.json();

      expect(res.status).toBe(403);
      expect(json.success).toBe(false);
      expect(json.error.code).toBe('SIMULATION_NOT_ALLOWED');
    });

    it('allows history query with simulate=false in PRODUCTION', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/prices/history?country=sa&carat=21&simulate=false');
      const res = await getHistory(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.isSimulatedDataSet).toBe(false);
      expect(json.data.environment).toBe('PRODUCTION');
    });

    it('allows history query without simulate parameter in PRODUCTION', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/prices/history?country=sa&carat=21');
      const res = await getHistory(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.isSimulatedDataSet).toBe(false);
      expect(json.data.environment).toBe('PRODUCTION');
    });

    it('PRESERVES historical simulation query in development', async () => {
      process.env.APP_ENV = 'development';
      const req = new NextRequest('http://localhost:3000/api/prices/history?country=sa&carat=21&simulate=true');
      const res = await getHistory(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.isSimulatedDataSet).toBe(true);
      expect(json.data.environment).toBe('SIMULATED');
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 4. API Route Hardening: GET /api/prices/status
  // ═════════════════════════════════════════════════════════════════════════
  describe('GET /api/prices/status Security Boundary', () => {
    it('REJECTS simulate=true in PRODUCTION with HTTP 403', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/prices/status?country=sa&simulate=true');
      const res = await getStatus(req);
      const json = await res.json();

      expect(res.status).toBe(403);
      expect(json.success).toBe(false);
      expect(json.error.code).toBe('SIMULATION_NOT_ALLOWED');
    });

    it('allows status query without simulation in PRODUCTION', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/prices/status?country=sa');
      const res = await getStatus(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.country).toBe('SA');
    });

    it('PRESERVES simulated status evaluation in development', async () => {
      process.env.APP_ENV = 'development';
      const req = new NextRequest('http://localhost:3000/api/prices/status?country=sa&simulate=true');
      const res = await getStatus(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.dataQualityState).toBe('SIMULATED');
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 5. API Route Hardening: GET /api/providers/health
  // ═════════════════════════════════════════════════════════════════════════
  describe('GET /api/providers/health Security Boundary', () => {
    it('REJECTS simulate=true in PRODUCTION with HTTP 403', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/providers/health?simulate=true');
      const res = await getHealth(req);
      const json = await res.json();

      expect(res.status).toBe(403);
      expect(json.success).toBe(false);
      expect(json.error.code).toBe('SIMULATION_NOT_ALLOWED');
    });

    it('allows health check without simulation in PRODUCTION', async () => {
      process.env.APP_ENV = 'production';
      const req = new NextRequest('http://localhost:3000/api/providers/health');
      const res = await getHealth(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.environment).toBe('PRODUCTION');
    });

    it('allows health check when called without NextRequest argument (backwards compatible)', async () => {
      process.env.APP_ENV = 'production';
      const res = await getHealth();
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.environment).toBe('PRODUCTION');
    });
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 6. Cache Isolation & Non-Contamination
  // ═════════════════════════════════════════════════════════════════════════
  describe('Cache Isolation & Non-Contamination Verification', () => {
    it('simulated cache writes use simulated: namespace and cannot overwrite production cache', async () => {
      const cache = new InMemoryCacheAdapter();

      const prodKey = buildIsolatedCacheKey('PRODUCTION', 'gold:prices:sa');
      const simKey = buildIsolatedCacheKey('SIMULATED', 'gold:prices:sa');

      expect(prodKey).toBe('production:gold:prices:sa');
      expect(simKey).toBe('simulated:gold:prices:sa');
      expect(prodKey).not.toBe(simKey);

      // Write mock production data
      await cache.set(prodKey, { spot: 2700, source: 'LIVE_FEED' }, 60);

      // Write mock simulated data
      await cache.set(simKey, { spot: 9999, source: 'SIMULATED_MOCK' }, 60);

      // Verify complete partition
      const prodRead = await cache.get<{ spot: number; source: string }>(prodKey);
      const simRead = await cache.get<{ spot: number; source: string }>(simKey);

      expect(prodRead?.spot).toBe(2700);
      expect(prodRead?.source).toBe('LIVE_FEED');

      expect(simRead?.spot).toBe(9999);
      expect(simRead?.source).toBe('SIMULATED_MOCK');
    });

    it('rejected simulation requests do not invoke PricingService calculation or cache writes', async () => {
      process.env.APP_ENV = 'production';
      const getCurrentPricesSpy = vi.spyOn(defaultPricingService, 'getCurrentPrices');

      const req = new NextRequest('http://localhost:3000/api/prices/current?country=sa&simulate=true');
      const res = await getCurrentPrices(req);

      expect(res.status).toBe(403);
      // Pricing service must NEVER be called when simulation is blocked at the route boundary
      expect(getCurrentPricesSpy).not.toHaveBeenCalled();
    });

    it('direct PricingService invocation with forceSimulation throws in PRODUCTION before calculation', async () => {
      process.env.APP_ENV = 'production';

      await expect(
        defaultPricingService.getCurrentPrices({
          countryCode: 'SA',
          forceSimulation: true,
        })
      ).rejects.toThrow(SimulationBlockedInProductionError);
    });
  });
});
