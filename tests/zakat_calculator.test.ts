import { describe, it, expect } from 'vitest';
import {
  calculateGoldZakat,
  DEFAULT_GOLD_NISAB_GRAMS_24K,
  ZAKAT_RATE_PERCENT,
  SCHOLARLY_DISCLAIMER_AR,
} from '@/domain/zakat/zakat-calculator';

describe('Zakat Calculator Domain Service (Phase 4E / 4.1 Audit)', () => {
  const price24k = 325.53; // SAR per gram

  it('calculates Zakat accurately for exactly 85g of pure 24K gold (exact Nisab)', () => {
    const result = calculateGoldZakat({
      weightGrams: 85,
      carat: 24,
      price24kPerGram: price24k,
      hawlSatisfied: true,
    });

    expect(result.pureGoldEquivalentGrams).toBe(85);
    expect(result.isNisabReached).toBe(true);
    expect(result.isZakatDue).toBe(true);
    expect(result.zakatRatePercent).toBe(2.5);
    // 85 * 0.025 = 2.125 grams
    expect(result.zakatDueGrams24k).toBe(2.125);
    // 2.125 * 325.53 = 691.75125 -> 691.75 SAR
    expect(result.zakatDueValue).toBe(691.75);
    expect(result.currencyCode).toBe('SAR');
    expect(result.scholarlyDisclaimerAr).toBe(SCHOLARLY_DISCLAIMER_AR);
  });

  it('converts 21K gold accurately to pure gold equivalent and checks Nisab', () => {
    // 100g of 21K gold: 100 * (21/24) = 87.5g pure gold (exceeds 85g Nisab)
    const result = calculateGoldZakat({
      weightGrams: 100,
      carat: 21,
      price24kPerGram: price24k,
      hawlSatisfied: true,
    });

    expect(result.pureGoldEquivalentGrams).toBe(87.5);
    expect(result.isNisabReached).toBe(true);
    expect(result.isZakatDue).toBe(true);
    // 87.5 * 0.025 = 2.1875 grams
    expect(result.zakatDueGrams24k).toBe(2.1875);
    // 2.1875 * 325.53 = 712.096875 -> 712.10 SAR
    expect(result.zakatDueValue).toBe(712.1);
  });

  it('evaluates all 5 supported carats at their exact Nisab thresholds', () => {
    const carats = [24, 22, 21, 18, 14] as const;

    for (const c of carats) {
      // Required gross weight to reach 85g pure 24K: 85 / (c / 24) = (85 * 24) / c
      const exactNisabGrossWeight = (85 * 24) / c;

      const result = calculateGoldZakat({
        weightGrams: exactNisabGrossWeight,
        carat: c,
        price24kPerGram: price24k,
        hawlSatisfied: true,
      });

      expect(result.pureGoldEquivalentGrams).toBeCloseTo(85, 2);
      expect(result.isNisabReached).toBe(true);
      expect(result.isZakatDue).toBe(true);
      expect(result.zakatDueGrams24k).toBeCloseTo(2.125, 3);
    }
  });

  it('returns zero Zakat due when gold weight is below Nisab', () => {
    // 80g of 24K gold: below 85g Nisab
    const result = calculateGoldZakat({
      weightGrams: 80,
      carat: 24,
      price24kPerGram: price24k,
      hawlSatisfied: true,
    });

    expect(result.pureGoldEquivalentGrams).toBe(80);
    expect(result.isNisabReached).toBe(false);
    expect(result.isZakatDue).toBe(false);
    expect(result.zakatDueGrams24k).toBe(0);
    expect(result.zakatDueValue).toBe(0);
    expect(result.notesAr).toContain('لم يبلغ النصاب الشرعي');
  });

  it('returns zero Zakat due when Hawl is explicitly false', () => {
    const result = calculateGoldZakat({
      weightGrams: 100,
      carat: 24,
      price24kPerGram: price24k,
      hawlSatisfied: false,
    });

    expect(result.isNisabReached).toBe(true);
    expect(result.isZakatDue).toBe(false);
    expect(result.zakatDueGrams24k).toBe(0);
    expect(result.zakatDueValue).toBe(0);
    expect(result.notesAr).toContain('لم يكتمل عليه الحول الهجري');
  });

  it('does NOT silently declare Zakat due when Hawl is undefined/unknown', () => {
    // Audit Requirement: Do not silently calculate Zakat as due when the required conditions are unknown.
    const result = calculateGoldZakat({
      weightGrams: 100,
      carat: 24,
      price24kPerGram: price24k,
      // hawlSatisfied is omitted (undefined)
    });

    expect(result.isNisabReached).toBe(true);
    expect(result.isZakatDue).toBe(false); // Must NOT be due!
    expect(result.zakatDueGrams24k).toBe(0);
    expect(result.zakatDueValue).toBe(0);
    expect(result.notesAr).toContain('لم يتم تحديد أو تأكيد اكتمال الحول الهجري');
  });

  it('handles personal customary jewelry with explicit scholarly difference notice', () => {
    const result = calculateGoldZakat({
      weightGrams: 100,
      carat: 21,
      price24kPerGram: price24k,
      holdingPurpose: 'PERSONAL_CUSTOMARY_JEWELLERY',
      hawlSatisfied: true,
    });

    expect(result.isNisabReached).toBe(true);
    expect(result.notesAr).toContain('محل خلاف فقهي معتبر');
    expect(result.notesAr).toContain('جمهور الفقهاء');
    expect(result.notesAr).toContain('الحنفية');
  });

  it('supports configurable custom Nisab baseline', () => {
    const result = calculateGoldZakat({
      weightGrams: 88,
      carat: 24,
      price24kPerGram: price24k,
      customNisabGrams24k: 90,
      hawlSatisfied: true,
    });

    expect(result.nisabGramsReference).toBe(90);
    expect(result.isNisabReached).toBe(false);
  });

  it('validates inputs strictly and rejects invalid numbers and unsupported carats', () => {
    // Negative weight
    expect(() =>
      calculateGoldZakat({ weightGrams: -10, carat: 24, price24kPerGram: 300 })
    ).toThrow();

    // Zero weight
    expect(() =>
      calculateGoldZakat({ weightGrams: 0, carat: 24, price24kPerGram: 300 })
    ).toThrow();

    // Unsupported carat (e.g. 10K or 99K)
    expect(() =>
      calculateGoldZakat({ weightGrams: 50, carat: 10 as any, price24kPerGram: 300 })
    ).toThrow(/INVALID_CARAT/);

    // Negative price
    expect(() =>
      calculateGoldZakat({ weightGrams: 50, carat: 24, price24kPerGram: -5 })
    ).toThrow();
  });
});
