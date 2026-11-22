import { describe, it, expect } from 'vitest';
import {
  calculateSaudiGoldPrices,
  calculateCaratFrom24K,
  SUPPORTED_CARATS,
} from '@/domain/pricing/engine';
import {
  roundHalfUp,
  formatDecimal,
  TROY_OUNCE_IN_GRAMS,
  PricingValidationError,
} from '@/domain/pricing/decimal';

describe('Task 2 — Gold Pricing Engine Suite', () => {
  const validSpotUSD = 2700.0;
  const validUsdSar = 3.75;
  const mockNow = '2026-11-22T12:00:00.000Z';

  it('calculates 24K pure gold price per gram with exact troy ounce divisor', () => {
    const result = calculateSaudiGoldPrices({
      spotPriceUSD: validSpotUSD,
      spotPriceCurrency: 'USD',
      usdToSarRate: validUsdSar,
      sourceProvider: 'TestProvider',
      sourceTimestamp: mockNow,
      retrievalTimestamp: mockNow,
      dataStatus: 'LIVE',
      isSimulated: false,
    });

    // Formula: (2700 * 3.75) / 31.1034768 = 10125 / 31.1034768 = 325.52627471...
    const expectedOunceSAR = 2700.0 * 3.75;
    const expected24kRaw = expectedOunceSAR / TROY_OUNCE_IN_GRAMS;

    expect(result.currency).toBe('SAR');
    expect(result.pricePerTroyOunceUSD).toBe(2700.0);
    expect(result.pricePerTroyOunceSAR.display).toBe(10125.0);
    expect(result.carats[24].purityFactor).toBe(1.0);
    expect(result.carats[24].rawPricePerGram).toBeCloseTo(expected24kRaw, 6);
    expect(result.carats[24].displayPricePerGram).toBe(325.53);
    expect(result.carats[24].displayPriceFormatted).toBe('325.53');
  });

  it('calculates all required carats (24K, 22K, 21K, 18K, 14K) accurately', () => {
    const result = calculateSaudiGoldPrices({
      spotPriceUSD: validSpotUSD,
      spotPriceCurrency: 'USD',
      usdToSarRate: validUsdSar,
      sourceProvider: 'TestProvider',
      sourceTimestamp: mockNow,
      retrievalTimestamp: mockNow,
      dataStatus: 'LIVE',
      isSimulated: false,
    });

    const c24Raw = result.carats[24].rawPricePerGram;

    // 22K = 22/24 = 0.916666...
    expect(result.carats[22].purityFactor).toBeCloseTo(22 / 24, 6);
    expect(result.carats[22].rawPricePerGram).toBeCloseTo(c24Raw * (22 / 24), 6);
    expect(result.carats[22].displayPricePerGram).toBe(298.40);

    // 21K = 21/24 = 0.875
    expect(result.carats[21].purityFactor).toBe(0.875);
    expect(result.carats[21].rawPricePerGram).toBeCloseTo(c24Raw * 0.875, 6);
    expect(result.carats[21].displayPricePerGram).toBe(284.84);

    // 18K = 18/24 = 0.75
    expect(result.carats[18].purityFactor).toBe(0.75);
    expect(result.carats[18].rawPricePerGram).toBeCloseTo(c24Raw * 0.75, 6);
    expect(result.carats[18].displayPricePerGram).toBe(244.14);

    // 14K = 14/24 = 0.583333...
    expect(result.carats[14].purityFactor).toBeCloseTo(14 / 24, 6);
    expect(result.carats[14].rawPricePerGram).toBeCloseTo(c24Raw * (14 / 24), 6);
    expect(result.carats[14].displayPricePerGram).toBe(189.89);
  });

  it('preserves metadata, status, and source traceability in output', () => {
    const result = calculateSaudiGoldPrices({
      spotPriceUSD: 2750.25,
      spotPriceCurrency: 'USD',
      usdToSarRate: 3.75,
      sourceProvider: 'GoldAPI.io',
      sourceTimestamp: '2026-11-22T10:15:30.000Z',
      retrievalTimestamp: '2026-11-22T10:15:31.500Z',
      dataStatus: 'LIVE',
      isSimulated: false,
    });

    expect(result.sourceMetadata.sourceProvider).toBe('GoldAPI.io');
    expect(result.sourceMetadata.sourceTimestamp).toBe('2026-11-22T10:15:30.000Z');
    expect(result.sourceMetadata.retrievalTimestamp).toBe('2026-11-22T10:15:31.500Z');
    expect(result.sourceMetadata.isSimulated).toBe(false);
    expect(result.sourceMetadata.usdToSarRate).toBe(3.75);
    expect(result.dataFreshnessStatus).toBe('LIVE');
    expect(result.calculationTimestamp).toBeDefined();
  });

  describe('Decimal & Rounding Strategy', () => {
    it('applies unbiased Half-Up rounding for midpoints', () => {
      // 0.005 rounds up to 0.01
      expect(roundHalfUp(0.005, 2)).toBe(0.01);
      // 0.0049 rounds down to 0.00
      expect(roundHalfUp(0.0049, 2)).toBe(0.0);
      // 1.005 rounds to 1.01 (classic IEEE 754 bug test)
      expect(roundHalfUp(1.005, 2)).toBe(1.01);
      // 284.835 rounds to 284.84
      expect(roundHalfUp(284.835, 2)).toBe(284.84);
      // 284.834 rounds to 284.83
      expect(roundHalfUp(284.834, 2)).toBe(284.83);
    });

    it('formats decimal strings consistently with padding', () => {
      expect(formatDecimal(325.5, 2)).toBe('325.50');
      expect(formatDecimal(325, 2)).toBe('325.00');
      expect(formatDecimal(325.536, 2)).toBe('325.54');
    });
  });

  describe('Strict Input Validation', () => {
    it('rejects non-finite, negative, and out-of-bounds spot prices', () => {
      expect(() =>
        calculateSaudiGoldPrices({
          spotPriceUSD: -50,
          spotPriceCurrency: 'USD',
          usdToSarRate: 3.75,
          sourceProvider: 'Test',
          sourceTimestamp: mockNow,
          retrievalTimestamp: mockNow,
          dataStatus: 'LIVE',
          isSimulated: false,
        })
      ).toThrow(PricingValidationError);

      expect(() =>
        calculateSaudiGoldPrices({
          spotPriceUSD: NaN,
          spotPriceCurrency: 'USD',
          usdToSarRate: 3.75,
          sourceProvider: 'Test',
          sourceTimestamp: mockNow,
          retrievalTimestamp: mockNow,
          dataStatus: 'LIVE',
          isSimulated: false,
        })
      ).toThrow(PricingValidationError);

      expect(() =>
        calculateSaudiGoldPrices({
          spotPriceUSD: Infinity,
          spotPriceCurrency: 'USD',
          usdToSarRate: 3.75,
          sourceProvider: 'Test',
          sourceTimestamp: mockNow,
          retrievalTimestamp: mockNow,
          dataStatus: 'LIVE',
          isSimulated: false,
        })
      ).toThrow(PricingValidationError);

      // Above maximum sanity bounds ($10,000)
      expect(() =>
        calculateSaudiGoldPrices({
          spotPriceUSD: 150000,
          spotPriceCurrency: 'USD',
          usdToSarRate: 3.75,
          sourceProvider: 'Test',
          sourceTimestamp: mockNow,
          retrievalTimestamp: mockNow,
          dataStatus: 'LIVE',
          isSimulated: false,
        })
      ).toThrow(PricingValidationError);
    });

    it('rejects invalid exchange rates outside plausible corridor', () => {
      expect(() =>
        calculateSaudiGoldPrices({
          spotPriceUSD: 2700,
          spotPriceCurrency: 'USD',
          usdToSarRate: 1.5, // Implausible for SAR
          sourceProvider: 'Test',
          sourceTimestamp: mockNow,
          retrievalTimestamp: mockNow,
          dataStatus: 'LIVE',
          isSimulated: false,
        })
      ).toThrow(PricingValidationError);
    });

    it('rejects invalid or non-ISO timestamps', () => {
      expect(() =>
        calculateSaudiGoldPrices({
          spotPriceUSD: 2700,
          spotPriceCurrency: 'USD',
          usdToSarRate: 3.75,
          sourceProvider: 'Test',
          sourceTimestamp: 'not-a-timestamp',
          retrievalTimestamp: mockNow,
          dataStatus: 'LIVE',
          isSimulated: false,
        })
      ).toThrow(PricingValidationError);
    });

    it('rejects empty or whitespace-only provider identifier', () => {
      expect(() =>
        calculateSaudiGoldPrices({
          spotPriceUSD: 2700,
          spotPriceCurrency: 'USD',
          usdToSarRate: 3.75,
          sourceProvider: '   ',
          sourceTimestamp: mockNow,
          retrievalTimestamp: mockNow,
          dataStatus: 'LIVE',
          isSimulated: false,
        })
      ).toThrow(PricingValidationError);
    });
  });
});
