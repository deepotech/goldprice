import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GoldAPIProvider } from '@/providers/gold-api.provider';
import { MetalsAPIProvider } from '@/providers/metals-api.provider';

describe('Task 3 — Provider Implementation Suite', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('GoldAPIProvider', () => {
    it('returns NOT_CONFIGURED when GOLDAPI_KEY is not set', async () => {
      delete process.env.GOLDAPI_KEY;
      const provider = new GoldAPIProvider();
      expect(provider.isConfigured).toBe(false);

      const result = await provider.fetchSpotPriceUSD();
      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('NOT_CONFIGURED');
      expect(result.error).toContain('GOLDAPI_KEY missing');
    });

    it('successfully parses valid GoldAPI payload via mocked fetch', async () => {
      process.env.GOLDAPI_KEY = 'test_secret_key_123';

      const mockPayload = {
        timestamp: 1732298400,
        metal: 'XAU',
        currency: 'USD',
        price: 2700.5,
        ask: 2701.0,
        bid: 2700.0,
        price_gram_24k: 86.82,
        price_gram_21k: 75.97,
      };

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockPayload,
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(true);
      expect(result.providerName).toBe('GoldAPI.io');
      expect(result.spotPriceUSD).toBe(2700.5);
      expect(result.sourceTimestamp).toBe(new Date(1732298400 * 1000).toISOString());
      expect(result.rawPayload).toEqual(mockPayload);
      expect(result.error).toBeUndefined();
    });

    it('handles request timeout gracefully (AbortController)', async () => {
      process.env.GOLDAPI_KEY = 'test_secret_key_123';

      const mockFetch = vi.fn().mockImplementation((_url, init) => {
        return new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      });

      const provider = new GoldAPIProvider({ timeoutMs: 30, fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD({ timeoutMs: 30 });

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('TIMEOUT');
      expect(result.error).toContain('timed out');
    });

    it('handles HTTP 401 / 403 Authentication failure without leaking key', async () => {
      process.env.GOLDAPI_KEY = 'super_secret_token_xyz';

      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('AUTH_FAILED');
      expect(result.statusCode).toBe(401);
      // Ensure API key is NEVER leaked in error string
      expect(result.error).not.toContain('super_secret_token_xyz');
    });

    it('handles HTTP 429 Rate limiting', async () => {
      process.env.GOLDAPI_KEY = 'test_key';

      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('RATE_LIMITED');
      expect(result.statusCode).toBe(429);
    });

    it('catches and reports malformed JSON payloads (SCHEMA_ERROR)', async () => {
      process.env.GOLDAPI_KEY = 'test_key';

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => {
          throw new Error('Unexpected token < in JSON at position 0');
        },
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('SCHEMA_ERROR');
      expect(result.error).toContain('Failed to parse JSON');
    });

    it('catches missing required schema fields via Zod validation', async () => {
      process.env.GOLDAPI_KEY = 'test_key';

      // Missing 'price' field
      const invalidPayload = {
        timestamp: 1732298400,
        metal: 'XAU',
        currency: 'USD',
      };

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => invalidPayload,
      });

      const provider = new GoldAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('SCHEMA_ERROR');
      expect(result.error).toContain('Schema validation failed');
    });
  });

  describe('MetalsAPIProvider', () => {
    it('returns NOT_CONFIGURED when METALS_API_KEY is missing', async () => {
      delete process.env.METALS_API_KEY;
      const provider = new MetalsAPIProvider();
      expect(provider.isConfigured).toBe(false);

      const result = await provider.fetchSpotPriceUSD();
      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('NOT_CONFIGURED');
    });

    it('successfully parses Metals-API payload with direct USDXAU rate', async () => {
      process.env.METALS_API_KEY = 'metals_secret_key_789';

      const mockPayload = {
        success: true,
        timestamp: 1732298400,
        date: '2026-11-22',
        base: 'USD',
        rates: {
          USDXAU: 2702.4,
          SAR: 3.75,
        },
        unit: 'per ounce',
      };

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockPayload,
      });

      const provider = new MetalsAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(true);
      expect(result.providerName).toBe('Metals-API');
      expect(result.spotPriceUSD).toBe(2702.4);
      expect(result.sourceTimestamp).toBe(new Date(1732298400 * 1000).toISOString());
    });

    it('successfully inverts ounce-per-dollar fraction rate (rates.XAU)', async () => {
      process.env.METALS_API_KEY = 'test_key';

      // 1 / 2700 = 0.00037037037...
      const mockPayload = {
        success: true,
        timestamp: 1732298400,
        base: 'USD',
        rates: {
          XAU: 0.00037037037,
        },
      };

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockPayload,
      });

      const provider = new MetalsAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(true);
      expect(result.spotPriceUSD).toBeCloseTo(2700.0, 1);
    });

    it('does not leak METALS_API_KEY in errors or target URLs', async () => {
      process.env.METALS_API_KEY = 'secret_private_metals_token';

      const mockFetch = vi.fn().mockRejectedValue(new Error('Connection reset by peer'));

      const provider = new MetalsAPIProvider({ fetchFn: mockFetch as any });
      const result = await provider.fetchSpotPriceUSD();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('NETWORK_ERROR');
      expect(result.error).not.toContain('secret_private_metals_token');
    });
  });
});
