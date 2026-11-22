import { describe, it, expect } from 'vitest';
import { evaluateVatRules, calculateRetailOrderPrice } from '@/domain/tax/vat-calculator';
import { calculateSaudiGoldPrices } from '@/domain/pricing/engine';

describe('Task 9 — Tax Separation & ZATCA Compliance Suite', () => {
  it('guarantees raw gold pricing engine does not depend on VAT or retail inputs', () => {
    const rawOutput = calculateSaudiGoldPrices({
      spotPriceUSD: 2700.0,
      spotPriceCurrency: 'USD',
      usdToSarRate: 3.75,
      sourceProvider: 'TestProvider',
      sourceTimestamp: '2026-11-22T12:00:00.000Z',
      retrievalTimestamp: '2026-11-22T12:00:00.000Z',
      dataStatus: 'LIVE',
      isSimulated: false,
    });

    // Output contains pure market valuations per gram without VAT distortion
    expect(rawOutput.carats[24].displayPricePerGram).toBe(325.53);
    expect(rawOutput.carats[21].displayPricePerGram).toBe(284.84);
    // Ensure no retail or tax properties exist on raw engine output
    expect((rawOutput as any).vatAmount).toBeUndefined();
    expect((rawOutput as any).makingCharge).toBeUndefined();
  });

  describe('ZATCA Article 36 VAT Rules', () => {
    it('applies 0% VAT to certified, tradable investment bullion >= 99% purity', () => {
      const result = evaluateVatRules({
        countryCode: 'SA',
        classification: 'INVESTMENT_BULLION',
        carat: 24,
        hasPurityCertificate: true,
        isTradableMarketStandard: true,
      });

      expect(result.isZeroRated).toBe(true);
      expect(result.vatRatePercent).toBe(0.0);
      expect(result.legalStatus).toBe('CONFIRMED');
      expect(result.legalBasisAr).toContain('المادة (36)');
    });

    it('does NOT automatically zero-rate 24K items without certification (marks PENDING_LEGAL_VERIFICATION)', () => {
      const result = evaluateVatRules({
        countryCode: 'SA',
        classification: 'INVESTMENT_BULLION',
        carat: 24,
        hasPurityCertificate: false, // Missing certificate!
        isTradableMarketStandard: false,
      });

      expect(result.isZeroRated).toBe(false);
      expect(result.vatRatePercent).toBe(15.0);
      expect(result.legalStatus).toBe('PENDING_LEGAL_VERIFICATION');
    });

    it('applies standard 15% VAT to retail jewellery across all carats', () => {
      for (const carat of [24, 22, 21, 18, 14] as const) {
        const result = evaluateVatRules({
          countryCode: 'SA',
          classification: 'RETAIL_JEWELLERY',
          carat,
        });

        expect(result.isZeroRated).toBe(false);
        expect(result.vatRatePercent).toBe(15.0);
        expect(result.legalStatus).toBe('CONFIRMED');
      }
    });
  });

  describe('Retail Order Price Calculation with Decoupled VAT', () => {
    it('accurately computes 21K retail jewellery with making charges and 15% VAT', () => {
      // 10 grams of 21K @ 284.84 raw price + 30 SAR/g making charge
      const order = calculateRetailOrderPrice({
        weightGrams: 10,
        carat: 21,
        rawGoldPricePerGram: 284.84,
        makingChargePerGram: 30,
        classification: 'RETAIL_JEWELLERY',
        countryCode: 'SA',
      });

      expect(order.rawGoldValue).toBe(2848.4);
      expect(order.makingChargeTotal).toBe(300.0);
      expect(order.subtotalBeforeTax).toBe(3148.4);
      // 15% of 3148.40 = 472.26
      expect(order.vatAmount).toBe(472.26);
      expect(order.grandTotal).toBe(3620.66);
      expect(order.pricePerGramTotal).toBe(362.07);
    });

    it('accurately computes 24K certified investment bullion with 0% VAT', () => {
      // 100 grams of 24K @ 325.53 raw price + 5 SAR/g minting premium
      const order = calculateRetailOrderPrice({
        weightGrams: 100,
        carat: 24,
        rawGoldPricePerGram: 325.53,
        makingChargePerGram: 5,
        classification: 'INVESTMENT_BULLION',
        countryCode: 'SA',
        hasPurityCertificate: true,
        isTradableMarketStandard: true,
      });

      expect(order.rawGoldValue).toBe(32553.0);
      expect(order.makingChargeTotal).toBe(500.0);
      expect(order.subtotalBeforeTax).toBe(33053.0);
      expect(order.isZeroRated).toBe(true);
      expect(order.vatAmount).toBe(0.0);
      expect(order.grandTotal).toBe(33053.0);
    });
  });
});
