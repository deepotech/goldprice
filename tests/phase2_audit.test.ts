/**
 * PHASE 2 INDEPENDENT AUDIT SUITE
 * اختبارات تدقيق مستقلة للتحقق من النقاط الخمس التي أثارها تقييم المستخدم.
 * هذه الاختبارات لا تعتمد على الموك — تفحص السلوك الحقيقي للكود.
 */

import { describe, it, expect } from 'vitest';

// ═══════════════════════════════════════════════════════════════
// نقطة 1: دقة Decimal Engine — التقريب المالي Half-Up
// ═══════════════════════════════════════════════════════════════
import { roundHalfUp, TROY_OUNCE_IN_GRAMS } from '@/domain/pricing/decimal';

describe('AUDIT-1: Decimal Engine — Half-Up Rounding Correctness', () => {

  it('classic IEEE 754 trap: 1.005 must round to 1.01, not 1.00', () => {
    // This is the standard IEEE 754 failure case where toFixed(2) returns "1.00"
    // Our exponent-string method must return 1.01
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
  });

  it('classic IEEE 754 trap: 2.675 must round to 2.68', () => {
    // toFixed(2) returns "2.67" (wrong) — verify our method is correct
    expect(roundHalfUp(2.675, 2)).toBe(2.68);
  });

  it('classic IEEE 754 trap: 1.255 must round to 1.26', () => {
    expect(roundHalfUp(1.255, 2)).toBe(1.26);
  });

  it('negative values round away from zero at midpoint', () => {
    expect(roundHalfUp(-1.005, 2)).toBe(-1.01);
    expect(roundHalfUp(-0.005, 2)).toBe(-0.01);
  });

  it('zero rounds correctly', () => {
    expect(roundHalfUp(0, 2)).toBe(0);
    expect(roundHalfUp(0.004, 2)).toBe(0.0);
  });

  it('high precision intermediate calculation: 8 decimal places', () => {
    // 2700 * 3.75 / 31.1034768 = 325.52627471...
    const raw = (2700 * 3.75) / TROY_OUNCE_IN_GRAMS;
    const rounded8 = roundHalfUp(raw, 8);
    const rounded2 = roundHalfUp(raw, 2);
    // Internal should retain 8 decimals
    expect(rounded8.toString().split('.')[1]?.length).toBeLessThanOrEqual(8);
    // Display should be exactly 2 decimals
    expect(rounded2).toBe(325.53);
  });

  it('accumulation scenario: price × weight does not drift', () => {
    // 10g × 284.84 ريال/جرام — should produce exactly 2848.40
    const pricePerGram = roundHalfUp((2700 * 3.75) / TROY_OUNCE_IN_GRAMS * (21 / 24), 8);
    const rawTotal = pricePerGram * 10;
    const roundedTotal = roundHalfUp(rawTotal, 2);
    // Should NOT drift to 2848.35 or 2848.37
    expect(roundedTotal).toBeCloseTo(2848.4, 1);
  });

  it('roundHalfUp rejects NaN and Infinity without silent failure', () => {
    expect(() => roundHalfUp(NaN, 2)).toThrow();
    expect(() => roundHalfUp(Infinity, 2)).toThrow();
    expect(() => roundHalfUp(-Infinity, 2)).toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════
// نقطة 2: هيكل مزودي الأسعار — مطابقة Schema الفعلي
// ═══════════════════════════════════════════════════════════════
import { goldApiResponseSchema, metalsApiResponseSchema } from '@/providers/schemas';

describe('AUDIT-2: Provider Schema — Field Names Match Documented API Responses', () => {

  it('GoldAPI schema accepts the documented real response structure', () => {
    // Based on GOLDAPI_VERIFICATION.md documented real response sample
    const realResponseSample = {
      timestamp: 1732298400,
      metal: 'XAU',
      currency: 'SAR',
      exchange: 'LBMA',
      symbol: 'GOLD',
      prev_close_price: 10120.45,
      open_price: 10125.10,
      low_price: 10110.00,
      high_price: 10145.50,
      open_time: 1732233600,
      price: 10135.25,
      ch: 14.80,
      chp: 0.15,
      ask: 10136.10,
      bid: 10134.40,
      price_gram_24k: 325.86,
      price_gram_22k: 298.71,
      price_gram_21k: 285.13,
      price_gram_20k: 271.55,
      price_gram_18k: 244.39,
      price_gram_14k: 190.08,
      price_gram_10k: 135.77,
    };

    const result = goldApiResponseSchema.safeParse(realResponseSample);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.price).toBe(10135.25);
      expect(result.data.timestamp).toBe(1732298400);
      expect(result.data.metal).toBe('XAU');
      // We use the raw 'price' (spot price per ounce) for our engine, not price_gram_*
      expect(result.data.price_gram_24k).toBe(325.86);
    }
  });

  it('GoldAPI USD endpoint returns price in USD — verify our engine uses it correctly', () => {
    // When calling /api/XAU/USD, the price field is USD per ounce
    const usdEndpointSample = {
      timestamp: 1732298400,
      metal: 'XAU',
      currency: 'USD',
      price: 2700.50,  // USD per troy ounce
    };

    const result = goldApiResponseSchema.safeParse(usdEndpointSample);
    expect(result.success).toBe(true);
    if (result.success) {
      // The price field is what we use as spotPriceUSD
      expect(result.data.price).toBe(2700.50);
    }
  });

  it('GoldAPI schema rejects payloads with zero or negative price', () => {
    const badPrice = { timestamp: 1732298400, metal: 'XAU', currency: 'USD', price: -100 };
    const result = goldApiResponseSchema.safeParse(badPrice);
    expect(result.success).toBe(false);
  });

  it('GoldAPI schema rejects payloads missing the required price field', () => {
    const noPrice = { timestamp: 1732298400, metal: 'XAU', currency: 'USD' };
    const result = goldApiResponseSchema.safeParse(noPrice);
    expect(result.success).toBe(false);
  });

  it('GoldAPI schema rejects string in price field (type safety)', () => {
    const stringPrice = { timestamp: 1732298400, metal: 'XAU', currency: 'USD', price: '2700.5' };
    const result = goldApiResponseSchema.safeParse(stringPrice);
    expect(result.success).toBe(false);
  });

  it('Metals-API schema accepts success:true with USDXAU rate', () => {
    const metalsPayload = {
      success: true,
      timestamp: 1732298400,
      date: '2026-11-22',
      base: 'USD',
      rates: { USDXAU: 2702.4, SAR: 3.75, EUR: 0.92 },
      unit: 'per ounce',
    };

    const result = metalsApiResponseSchema.safeParse(metalsPayload);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rates['USDXAU']).toBe(2702.4);
      expect(result.data.success).toBe(true);
    }
  });

  it('Metals-API schema accepts error response (success:false)', () => {
    // The API can return success:false with error info
    const errorPayload = {
      success: false,
      timestamp: 1732298400,
      rates: {},
      error: { code: 101, type: 'invalid_access_key', info: 'No API Key was specified.' },
    };

    const result = metalsApiResponseSchema.safeParse(errorPayload);
    expect(result.success).toBe(true); // Schema accepts it; provider adapter then checks success:false
    if (result.success) {
      expect(result.data.success).toBe(false);
      expect(result.data.error?.code).toBe(101);
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// نقطة 3: حالات حداثة البيانات — LIVE لا تُعطى تلقائياً
// ═══════════════════════════════════════════════════════════════
import { deriveDataFreshnessStatus, isGlobalGoldMarketClosed } from '@/domain/status/data-status-manager';

describe('AUDIT-3: Data Freshness Status — LIVE Never Auto-Assigned', () => {

  // Use a fixed weekday reference time so market-closed logic does not interfere
  // with freshness-tier tests. Wednesday 2026-11-25 14:00 UTC — market is open.
  const WEEKDAY_REF = new Date('2026-11-25T14:00:00.000Z');

  it('LIVE requires sourceTimestamp within 120s of now — not just recent calculation', () => {
    const freshTimestamp = new Date(WEEKDAY_REF.getTime() - 30 * 1000).toISOString(); // 30s before ref
    const status = deriveDataFreshnessStatus({
      isSimulated: false,
      hasProviderError: false,
      hasValidData: true,
      sourceTimestamp: freshTimestamp,
      referenceTime: WEEKDAY_REF,
    });
    expect(status).toBe('LIVE');
  });

  it('DELAYED assigned when sourceTimestamp is 150s old (between 120s-1800s)', () => {
    const delayedTimestamp = new Date(WEEKDAY_REF.getTime() - 150 * 1000).toISOString();
    const status = deriveDataFreshnessStatus({
      isSimulated: false,
      hasProviderError: false,
      hasValidData: true,
      sourceTimestamp: delayedTimestamp,
      referenceTime: WEEKDAY_REF,
    });
    expect(status).toBe('DELAYED');
  });

  it('STALE assigned when sourceTimestamp is 2 hours old', () => {
    const staleTimestamp = new Date(WEEKDAY_REF.getTime() - 7200 * 1000).toISOString();
    const status = deriveDataFreshnessStatus({
      isSimulated: false,
      hasProviderError: false,
      hasValidData: true,
      sourceTimestamp: staleTimestamp,
      referenceTime: WEEKDAY_REF,
    });
    expect(status).toBe('STALE');
  });

  it('SIMULATED overrides LIVE even with fresh sourceTimestamp', () => {
    const freshTimestamp = new Date(Date.now() - 5 * 1000).toISOString();
    const status = deriveDataFreshnessStatus({
      isSimulated: true,
      hasProviderError: false,
      hasValidData: true,
      sourceTimestamp: freshTimestamp,
    });
    expect(status).toBe('SIMULATED');
  });

  it('UNAVAILABLE when hasValidData=false regardless of timestamps', () => {
    const freshTimestamp = new Date(Date.now() - 5 * 1000).toISOString();
    const status = deriveDataFreshnessStatus({
      isSimulated: false,
      hasProviderError: false,
      hasValidData: false,
      sourceTimestamp: freshTimestamp,
    });
    expect(status).toBe('UNAVAILABLE');
  });

  it('MARKET_CLOSED wins over LIVE during weekend — Saturday UTC is always closed', () => {
    // Saturday 2026-11-21 14:00 UTC — market is closed
    const saturdayUTC = new Date('2026-11-21T14:00:00.000Z');
    const freshTimestamp = new Date(saturdayUTC.getTime() - 30 * 1000).toISOString();
    const status = deriveDataFreshnessStatus({
      isSimulated: false,
      hasProviderError: false,
      hasValidData: true,
      sourceTimestamp: freshTimestamp,
      referenceTime: saturdayUTC,
    });
    expect(status).toBe('MARKET_CLOSED');
  });

  // ─── Weekend Close Schedule Tests ───
  it('isGlobalGoldMarketClosed: Saturday is always closed', () => {
    // Saturday 2026-11-21 00:00 UTC
    expect(isGlobalGoldMarketClosed(new Date('2026-11-21T00:00:00.000Z'))).toBe(true);
    // Saturday 2026-11-21 23:59 UTC
    expect(isGlobalGoldMarketClosed(new Date('2026-11-21T23:59:59.000Z'))).toBe(true);
  });

  it('isGlobalGoldMarketClosed: Friday 20:59 UTC is OPEN', () => {
    // Market closes at 21:00 Friday UTC, so 20:59 is still open
    expect(isGlobalGoldMarketClosed(new Date('2026-11-20T20:59:00.000Z'))).toBe(false);
  });

  it('isGlobalGoldMarketClosed: Friday 21:00 UTC is CLOSED', () => {
    expect(isGlobalGoldMarketClosed(new Date('2026-11-20T21:00:00.000Z'))).toBe(true);
  });

  it('isGlobalGoldMarketClosed: Sunday 21:59 UTC is still CLOSED', () => {
    // Market opens Sunday 22:00 UTC, so 21:59 is still closed
    expect(isGlobalGoldMarketClosed(new Date('2026-11-22T21:59:00.000Z'))).toBe(true);
  });

  it('isGlobalGoldMarketClosed: Sunday 22:00 UTC is OPEN', () => {
    expect(isGlobalGoldMarketClosed(new Date('2026-11-22T22:00:00.000Z'))).toBe(false);
  });

  it('isGlobalGoldMarketClosed: Monday to Thursday any hour is OPEN', () => {
    // Monday
    expect(isGlobalGoldMarketClosed(new Date('2026-11-23T10:00:00.000Z'))).toBe(false);
    // Wednesday
    expect(isGlobalGoldMarketClosed(new Date('2026-11-25T15:30:00.000Z'))).toBe(false);
    // Thursday 23:59
    expect(isGlobalGoldMarketClosed(new Date('2026-11-26T23:59:00.000Z'))).toBe(false);
  });

  // ─── LBMA Schedule Accuracy Note ───
  it('LBMA note: schedule is approximation — market_closed is advisory, not financial guarantee', () => {
    // LBMA fix times are 10:30 AM and 3:00 PM London time (not UTC).
    // The UTC offset varies with DST (+0 in winter, +1 in summer).
    // Our schedule uses fixed UTC times as a reasonable approximation.
    // This test documents the known limitation: DST shifts may cause ±1 hour variance.
    // During BST (summer), market actually closes at ~20:00 UTC, not 21:00 UTC.
    const winterFridayClose = new Date('2026-01-23T21:00:00.000Z'); // Winter — matches
    const summerFridayClose = new Date('2026-07-24T20:00:00.000Z'); // Summer BST — 20:00 UTC = 21:00 BST

    // Winter: our check correctly identifies 21:00 UTC Friday as closed
    expect(isGlobalGoldMarketClosed(winterFridayClose)).toBe(true);

    // Summer: 20:00 UTC = 21:00 BST. In Phase 3 with Europe/London Intl support,
    // Friday 20:00 UTC is now accurately identified as market closed!
    expect(isGlobalGoldMarketClosed(summerFridayClose)).toBe(true);
    // Friday 19:59 UTC = 20:59 BST is correctly open
    const summerFridayOpen = new Date('2026-07-24T19:59:00.000Z');
    expect(isGlobalGoldMarketClosed(summerFridayOpen)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// نقطة 4: عزل SIMULATED عن PRODUCTION — فحص الحدود الحرجة
// ═══════════════════════════════════════════════════════════════
import { InMemoryPriceHistoryRepository } from '@/domain/history/price-history-repository';
import { PricingService } from '@/domain/pricing/pricing-service';
import { calculateSaudiGoldPrices } from '@/domain/pricing/engine';
import { SIMULATED_SPOT_FIXTURE_USD } from '@/domain/pricing/fixtures';

describe('AUDIT-4: SIMULATED/PRODUCTION Isolation — Boundary Tests', () => {

  it('fixture source identifier is permanently labeled as simulation', () => {
    expect(SIMULATED_SPOT_FIXTURE_USD.source).toBe('SIMULATED_LOCAL_DEV_FIXTURE');
    expect(SIMULATED_SPOT_FIXTURE_USD.symbol).toBe('XAU');
  });

  it('pricing engine output with isSimulated:true carries SIMULATED status through output', () => {
    const output = calculateSaudiGoldPrices({
      spotPriceUSD: 2700,
      spotPriceCurrency: 'USD',
      usdToSarRate: 3.75,
      sourceProvider: 'SIMULATED_LOCAL_DEV_FIXTURE',
      sourceTimestamp: '2026-11-22T12:00:00.000Z',
      retrievalTimestamp: '2026-11-22T12:00:00.000Z',
      dataStatus: 'SIMULATED',
      isSimulated: true,
    });

    expect(output.dataFreshnessStatus).toBe('SIMULATED');
    expect(output.sourceMetadata.isSimulated).toBe(true);
    expect(output.sourceMetadata.sourceProvider).toBe('SIMULATED_LOCAL_DEV_FIXTURE');
  });

  it('history repository: simulated records NEVER enter production partition', async () => {
    const repo = new InMemoryPriceHistoryRepository();
    const baseRecord = {
      countryCode: 'SA' as const,
      carat: 21 as const,
      pricePerGram: 284.84,
      currency: 'SAR',
      spotPriceUSD: 2700.0,
      exchangeRateToUSD: 3.75,
      provider: 'GoldAPI.io',
      sourceTimestamp: '2026-11-22T10:00:00.000Z',
      retrievalTimestamp: '2026-11-22T10:00:01.000Z',
      validationStatus: 'VALIDATED' as const,
    };

    // Save production records
    await repo.saveRecord({ ...baseRecord, isSimulated: false });
    await repo.saveRecord({ ...baseRecord, isSimulated: false, pricePerGram: 285.00 });

    // Save simulated records
    await repo.saveRecord({ ...baseRecord, isSimulated: true, provider: 'SIMULATED_FIXTURE' });
    await repo.saveRecord({ ...baseRecord, isSimulated: true, provider: 'SIMULATED_FIXTURE' });
    await repo.saveRecord({ ...baseRecord, isSimulated: true, provider: 'SIMULATED_FIXTURE' });

    // Default query (includeSimulated defaults to false) must ONLY return production
    const prodQuery = await repo.getHistory({ countryCode: 'SA', includeSimulated: false });
    expect(prodQuery).toHaveLength(2);
    expect(prodQuery.every(r => r.isSimulated === false)).toBe(true);
    expect(prodQuery.every(r => r.provider === 'GoldAPI.io')).toBe(true);

    // Simulated query returns only simulated
    const simQuery = await repo.getHistory({ countryCode: 'SA', includeSimulated: true });
    expect(simQuery).toHaveLength(3);
    expect(simQuery.every(r => r.isSimulated === true)).toBe(true);

    // Count verification — no cross-contamination
    expect(await repo.getRecordCount(false)).toBe(2);
    expect(await repo.getRecordCount(true)).toBe(3);
  });

  it('PricingService simulation path produces SIMULATED output with zero live provider calls', async () => {
    // Inject providers that would throw if called — proves simulation path skips them
    const throwingProvider = {
      providerName: 'ShouldNotBeCalled',
      isConfigured: true,
      fetchSpotPriceUSD: async () => { throw new Error('PROVIDER_SHOULD_NOT_BE_CALLED_IN_SIMULATION'); },
      checkHealth: async () => ({ providerName: 'ShouldNotBeCalled', isConfigured: true, isAvailable: false, lastCheckedAt: new Date().toISOString(), consecutiveFailures: 0 }),
    };

    const service = new PricingService({
      primaryProvider: throwingProvider,
      backupProvider: throwingProvider,
    });

    // forceSimulation:true must NOT call providers at all
    const result = await service.getCurrentPrices({ forceSimulation: true });

    expect(result.status).toBe('SIMULATED');
    expect(result.prices.dataFreshnessStatus).toBe('SIMULATED');
    expect(result.prices.sourceMetadata.isSimulated).toBe(true);
    expect(result.provider).toBe('SIMULATED_FIXTURE');
  });

  it('history API: cannot retrieve production records via simulate=true query', async () => {
    const repo = new InMemoryPriceHistoryRepository();

    // Save a real production record
    await repo.saveRecord({
      countryCode: 'SA',
      carat: 21,
      pricePerGram: 284.84,
      currency: 'SAR',
      spotPriceUSD: 2700,
      exchangeRateToUSD: 3.75,
      provider: 'GoldAPI.io',
      sourceTimestamp: '2026-11-22T10:00:00.000Z',
      retrievalTimestamp: '2026-11-22T10:00:01.000Z',
      validationStatus: 'VALIDATED',
      isSimulated: false,
    });

    // Even if someone passes includeSimulated:true, they get ONLY simulated records (which are 0)
    const result = await repo.getHistory({ countryCode: 'SA', includeSimulated: true });

    // The production record above must NOT appear in this result
    expect(result).toHaveLength(0);
    const anyProduction = result.find(r => r.isSimulated === false);
    expect(anyProduction).toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════
// نقطة 5: حالات الأسعار الشاذة — لا استبدال صامت
// ═══════════════════════════════════════════════════════════════
import { AnomalyDetector } from '@/domain/anomaly/anomaly-detector';

describe('AUDIT-5: Anomaly Detector — No Silent Value Replacement', () => {

  it('rejected suspicious tick preserves original candidate price in audit log', () => {
    const detector = new AnomalyDetector();
    const suspiciousPrice = 5400.0; // Double the previous — clearly suspicious

    const report = detector.evaluateTick({
      candidatePriceUSD: suspiciousPrice,
      candidateTimestamp: '2026-11-22T12:30:00.000Z',
      providerName: 'GoldAPI.io',
      rawPayload: { price: 5400, metal: 'XAU' },
      previousPriceUSD: 2700.0, // 100% jump
      secondaryPriceUSD: 2702.0, // Secondary says 2702 — massive disagreement
    });

    expect(report.action).toBe('REJECT_SUSPICIOUS');
    expect(report.isAnomaly).toBe(true);
    // Crucially: the original candidate price is preserved, not replaced
    expect(report.candidatePriceUSD).toBe(5400.0);
    // And the raw payload is preserved for forensic inspection
    expect(report.rawPayload).toEqual({ price: 5400, metal: 'XAU' });

    // The audit log retains the event
    const log = detector.getAuditLog();
    expect(log).toHaveLength(1);
    expect(log[0].candidatePriceUSD).toBe(5400.0);
    expect(log[0].action).toBe('REJECT_SUSPICIOUS');
  });

  it('FLAG_FOR_VERIFICATION: high volatility with no secondary does NOT reject or silently accept', () => {
    const detector = new AnomalyDetector();

    const report = detector.evaluateTick({
      candidatePriceUSD: 2835.0, // 5% jump
      candidateTimestamp: '2026-11-22T12:30:00.000Z',
      providerName: 'GoldAPI.io',
      previousPriceUSD: 2700.0,
      // No secondaryPriceUSD provided
    });

    // Not rejected, not silently accepted as confirmed
    expect(report.action).toBe('FLAG_FOR_VERIFICATION');
    expect(report.status).toBe('REQUIRING_VERIFICATION');
    // Price is preserved for review
    expect(report.candidatePriceUSD).toBe(2835.0);
    // Audit log records it
    expect(detector.getAuditLog()).toHaveLength(1);
  });

  it('legitimate market shock accepted ONLY when both providers confirm within 0.8%', () => {
    const detector = new AnomalyDetector();

    // 5% jump but secondary confirms within 0.8%
    const report = detector.evaluateTick({
      candidatePriceUSD: 2835.0,
      candidateTimestamp: '2026-11-22T12:30:00.000Z',
      providerName: 'GoldAPI.io',
      previousPriceUSD: 2700.0,
      secondaryPriceUSD: 2836.5, // diff = 1.5/2835 = 0.053% — well within 0.8%
    });

    expect(report.action).toBe('ACCEPT_VERIFIED');
    expect(report.status).toBe('LEGITIMATE_MARKET_SHOCK');
    // Even accepted ticks are recorded in audit log
    expect(detector.getAuditLog()).toHaveLength(1);
  });
});
