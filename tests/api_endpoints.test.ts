import { describe, it, expect } from 'vitest';
import { GET as getCurrentPrices } from '@/app/api/prices/current/route';
import { GET as getStatus } from '@/app/api/prices/status/route';
import { GET as getHealth } from '@/app/api/providers/health/route';
import { GET as getHistory } from '@/app/api/prices/history/route';
import { NextRequest } from 'next/server';

describe('Task 10 — API Endpoints Suite', () => {
  describe('GET /api/prices/current', () => {
    it('returns simulated prices with explicit SIMULATED metadata when simulate=true', async () => {
      const req = new NextRequest('http://localhost:3000/api/prices/current?country=sa&simulate=true');
      const res = await getCurrentPrices(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.currency).toBe('SAR');
      expect(json.data.carats[24].displayPricePerGram).toBe(325.53);
      expect(json.data.carats[21].displayPricePerGram).toBe(284.84);
      expect(json.data.dataFreshnessStatus).toBe('SIMULATED');
      expect(json.meta.status).toBe('SIMULATED');
    });

    it('returns 400 Bad Request for unsupported country codes', async () => {
      const req = new NextRequest('http://localhost:3000/api/prices/current?country=invalid_xx');
      const res = await getCurrentPrices(req);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.success).toBe(false);
      expect(json.error.code).toBe('INVALID_COUNTRY');
    });
  });

  describe('GET /api/prices/status', () => {
    it('returns data status, market closed flag, and server time', async () => {
      const req = new NextRequest('http://localhost:3000/api/prices/status?country=sa');
      const res = await getStatus(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.country).toBe('SA');
      expect(typeof json.data.isGlobalMarketClosed).toBe('boolean');
      expect(json.data.serverTimeUTC).toBeDefined();
    });
  });

  describe('GET /api/providers/health', () => {
    it('returns health status without leaking API keys or secrets', async () => {
      const res = await getHealth();
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(Array.isArray(json.providers)).toBe(true);
      expect(json.providers.length).toBe(3);

      const providerNames = json.providers.map((p: any) => p.providerName);
      expect(providerNames).toContain('gold-api.com');
      expect(providerNames).toContain('GoldAPI.io');
      expect(providerNames).toContain('Metals-API');

      // Crucial: no secret keys or sensitive tokens exposed
      const serialized = JSON.stringify(json);
      expect(serialized).not.toContain('GOLD_API_COM_API_KEY');
      expect(serialized).not.toContain('GOLDAPI_KEY');
      expect(serialized).not.toContain('METALS_API_KEY');
      expect(serialized).not.toContain('access_token');
      expect(serialized).not.toContain('x-api-key');
    });
  });

  describe('GET /api/prices/history', () => {
    it('queries historical prices with parameter validation and data isolation', async () => {
      const req = new NextRequest('http://localhost:3000/api/prices/history?country=sa&carat=21&limit=10&simulate=true');
      const res = await getHistory(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.isSimulatedDataSet).toBe(true);
      expect(Array.isArray(json.data.records)).toBe(true);
    });

    it('rejects invalid carat parameters with 400 Bad Request', async () => {
      const req = new NextRequest('http://localhost:3000/api/prices/history?country=sa&carat=99');
      const res = await getHistory(req);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.success).toBe(false);
      expect(json.error.code).toBe('INVALID_CARAT');
    });
  });
});
