import { describe, it, expect } from 'vitest';
import {
  calculatePureGoldPrice,
  calculateCaratPrice,
  evaluateVatClassification,
  calculateEstimatedRetailPrice,
  TROY_OUNCE_IN_GRAMS,
} from '@/domain/pricing/calculator';
import { COUNTRIES } from '@/config/countries.config';

describe('Pricing Domain Calculations & Types', () => {
  const spotUSD = 2700.0;
  const rateSAR = 3.75;
  const currencyCode = 'SAR';

  it('should calculate pure 24K gold accurately with troy ounce divisor', () => {
    const pure = calculatePureGoldPrice(spotUSD, rateSAR, currencyCode);
    const expected = (spotUSD * rateSAR) / TROY_OUNCE_IN_GRAMS;
    expect(pure.rawPrice24kPerGram).toBeCloseTo(expected, 6);
    expect(pure.displayPrice24kPerGram).toBe(325.53);
    expect(pure.currencyCode).toBe('SAR');
  });

  it('should reject invalid or negative spot price and exchange rate', () => {
    expect(() => calculatePureGoldPrice(-10, rateSAR, currencyCode)).toThrow('INVALID_SPOT_PRICE');
    expect(() => calculatePureGoldPrice(spotUSD, 0, currencyCode)).toThrow('INVALID_EXCHANGE_RATE');
    expect(() => calculatePureGoldPrice(NaN, rateSAR, currencyCode)).toThrow('INVALID_SPOT_PRICE');
  });

  it('should calculate carats accurately according to purity fractions', () => {
    const pure = calculatePureGoldPrice(spotUSD, rateSAR, currencyCode);
    
    const c21 = calculateCaratPrice(pure, 21);
    expect(c21.purityFactor).toBe(21 / 24);
    expect(c21.displayPricePerGram).toBe(284.84);

    const c18 = calculateCaratPrice(pure, 18);
    expect(c18.purityFactor).toBe(18 / 24);
    expect(c18.displayPricePerGram).toBe(244.14);

    const c22 = calculateCaratPrice(pure, 22);
    expect(c22.displayPricePerGram).toBe(298.40);
  });

  it('should evaluate ZATCA VAT rules by product classification', () => {
    const sa = COUNTRIES.SA;

    // Certified Bullion -> 0% VAT
    const bullionVat = evaluateVatClassification(sa, 'INVESTMENT_BULLION', 24, true);
    expect(bullionVat.isZeroRated).toBe(true);
    expect(bullionVat.vatRatePercent).toBe(0.0);

    // Uncertified 24K Jewellery -> 15% VAT
    const jewellery24kVat = evaluateVatClassification(sa, 'RETAIL_JEWELLERY', 24, false);
    expect(jewellery24kVat.isZeroRated).toBe(false);
    expect(jewellery24kVat.vatRatePercent).toBe(15.0);

    // Standard 21K Jewellery -> 15% VAT
    const jewellery21kVat = evaluateVatClassification(sa, 'RETAIL_JEWELLERY', 21, false);
    expect(jewellery21kVat.isZeroRated).toBe(false);
    expect(jewellery21kVat.vatRatePercent).toBe(15.0);
  });

  it('should compute complete retail estimated order correctly', () => {
    const pure = calculatePureGoldPrice(spotUSD, rateSAR, currencyCode);
    const order = calculateEstimatedRetailPrice({
      weightGrams: 10,
      carat: 21,
      pureGold: pure,
      country: COUNTRIES.SA,
      makingChargePerGram: 30,
      classification: 'RETAIL_JEWELLERY',
    });

    // 10g * 284.8355... = ~2848.36 raw
    expect(order.rawGoldValue).toBe(2848.36);
    // 10g * 30 = 300 making
    expect(order.makingChargeTotal).toBe(300.00);
    // subtotal = 3148.36
    expect(order.subtotalBeforeTax).toBe(3148.36);
    // VAT 15% = 472.25
    expect(order.vatAmount).toBe(472.25);
    // grand total = 3620.61
    expect(order.grandTotal).toBe(3620.61);
    expect(order.pricePerGramTotal).toBe(362.06);
  });
});
