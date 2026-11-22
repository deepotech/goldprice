import { describe, it, expect } from 'vitest';
import {
  COUNTRIES,
  DEFAULT_COUNTRY,
  getCountryBySlug,
  getCountryByCode,
} from '@/config/countries.config';

describe('Country Configuration Suite', () => {
  it('should have Saudi Arabia as active default launch market', () => {
    expect(DEFAULT_COUNTRY.code).toBe('SA');
    expect(DEFAULT_COUNTRY.isActive).toBe(true);
    expect(DEFAULT_COUNTRY.currency.code).toBe('SAR');
    expect(DEFAULT_COUNTRY.direction).toBe('rtl');
    expect(DEFAULT_COUNTRY.locale).toBe('ar-SA');
  });

  it('should enforce official USD/SAR exchange peg (3.750000)', () => {
    const sa = COUNTRIES.SA;
    expect(sa.exchangeRate.isPeggedToUSD).toBe(true);
    expect(sa.exchangeRate.officialPegRateToUSD).toBe(3.75);
  });

  it('should verify Saudi VAT configuration conforms to ZATCA rules', () => {
    const sa = COUNTRIES.SA;
    expect(sa.vat.isVatEnabled).toBe(true);
    expect(sa.vat.standardRatePercent).toBe(15.0);
    expect(sa.vat.qualifyingInvestmentBullionZeroRated).toBe(true);
    expect(sa.vat.minimumPurityForZeroRating).toBe(99.0);
  });

  it('should lookup country by slug and code correctly', () => {
    const bySlug = getCountryBySlug('sa');
    expect(bySlug).toBeDefined();
    expect(bySlug?.code).toBe('SA');

    const byCode = getCountryByCode('SA');
    expect(byCode).toBeDefined();
    expect(byCode?.slug).toBe('sa');

    // Unknown slug returns undefined
    expect(getCountryBySlug('unknown')).toBeUndefined();
  });

  it('should keep other countries inactive in Phase 1 MVP', () => {
    expect(COUNTRIES.AE.isActive).toBe(false);
    expect(COUNTRIES.KW.isActive).toBe(false);
    expect(COUNTRIES.EG.isActive).toBe(false);
  });
});
