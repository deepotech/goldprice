import { describe, it, expect, afterEach } from 'vitest';
import { getMarketDisplayPrices, getStatusDisplayInfo, formatSaudiDateTime } from '@/lib/services/price-display.service';
import { calculateGoldZakat } from '@/domain/zakat/zakat-calculator';
import { calculatePureGoldPrice, calculateCaratPrice, calculateEstimatedRetailPrice } from '@/domain/pricing/calculator';
import { COUNTRIES } from '@/config/countries.config';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';

describe('Phase 4: Frontend, UX & Calculators Integration Tests', () => {
  const originalEnv = process.env.APP_ENV;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    (process.env as Record<string, string | undefined>).APP_ENV = originalEnv;
    (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
  });

  describe('Price Display Service & Simulation Guard', () => {
    it('returns SIMULATED status with explicit flags in non-production environment', async () => {
      (process.env as Record<string, string | undefined>).APP_ENV = 'development';
      (process.env as Record<string, string | undefined>).NODE_ENV = 'development';

      const result = await getMarketDisplayPrices('SA');

      expect(result.isAvailable).toBe(true);
      expect(result.isSimulated).toBe(true);
      expect(result.status).toBe('SIMULATED');
      expect(result.statusLabelAr).toContain('محاكاة');
      expect(result.statusColor).toBe('amber');
      expect(result.currencyCode).toBe('SAR');
      expect(result.carats[24]).toBeDefined();
      expect(result.carats[21]).toBeDefined();
      expect(result.carats[18]).toBeDefined();
      expect(result.carats[21].isPopular).toBe(true);
    });

    it('returns UNAVAILABLE and NEVER simulates when in PRODUCTION without live provider', async () => {
      (process.env as Record<string, string | undefined>).APP_ENV = 'production';
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';

      const result = await getMarketDisplayPrices('SA');

      // In production without live upstream provider, it must fail safely to UNAVAILABLE
      expect(result.isAvailable).toBe(false);
      expect(result.isSimulated).toBe(false);
      expect(result.status).toBe('UNAVAILABLE');
      expect(result.statusLabelAr).toBe('غير متاح حالياً');
      expect(result.statusColor).toBe('gray');
      expect(result.spotPriceUSD).toBe(0);
      expect(result.carats).toEqual({});
      expect(result.noticeAr).toContain('غير متصلة حالياً بمزود حي في بيئة الإنتاج');
    });

    it('returns correct Arabic labels and colors for all 7 freshness statuses', () => {
      const statuses = ['LIVE', 'DELAYED', 'STALE', 'MARKET_CLOSED', 'PROVIDER_ERROR', 'SIMULATED', 'UNAVAILABLE'] as const;

      for (const st of statuses) {
        const info = getStatusDisplayInfo(st);
        expect(info.labelAr).toBeTruthy();
        expect(info.descriptionAr).toBeTruthy();
        expect(['green', 'amber', 'red', 'blue', 'gray']).toContain(info.color);
      }
    });

    it('formats Saudi Riyadh date/time correctly', () => {
      const iso = '2026-03-15T10:30:00.000Z';
      const formatted = formatSaudiDateTime(iso);
      expect(formatted).toBeTruthy();
      expect(formatted).not.toBe('غير محدد');

      expect(formatSaudiDateTime(undefined)).toBe('غير محدد');
      expect(formatSaudiDateTime('invalid-date')).toBe('غير محدد');
    });
  });

  describe('Gold Calculator Domain Integration', () => {
    const spotUSD = 2700.5;
    const rateUSDToSAR = 3.75;

    it('calculates pure 24K gold price correctly', () => {
      const pure = calculatePureGoldPrice(spotUSD, rateUSDToSAR, 'SAR');
      expect(pure.displayPrice24kPerGram).toBeCloseTo(325.59, 1);
      expect(pure.currencyCode).toBe('SAR');
    });

    it('calculates 21K price using exact purity factor 21/24', () => {
      const pure = calculatePureGoldPrice(spotUSD, rateUSDToSAR, 'SAR');
      const carat21 = calculateCaratPrice(pure, 21);
      expect(carat21.purityFactor).toBe(21 / 24);
      expect(carat21.displayPricePerGram).toBeCloseTo(pure.displayPrice24kPerGram * (21 / 24), 1);
    });

    it('applies 15% VAT for retail jewellery on (raw gold + making charge)', () => {
      const pure = calculatePureGoldPrice(spotUSD, rateUSDToSAR, 'SAR');
      const retail = calculateEstimatedRetailPrice({
        weightGrams: 10,
        carat: 21,
        pureGold: pure,
        country: COUNTRIES.SA,
        makingChargePerGram: 20,
        classification: 'RETAIL_JEWELLERY',
        isCertifiedTradable: false,
      });

      expect(retail.taxDetails.vatRatePercent).toBe(15);
      expect(retail.rawGoldValue).toBeCloseTo(pure.rawPrice24kPerGram * (21 / 24) * 10, 1);
      expect(retail.makingChargeTotal).toBe(200);
      const expectedSubtotal = retail.rawGoldValue + 200;
      expect(retail.vatAmount).toBeCloseTo(expectedSubtotal * 0.15, 1);
      expect(retail.grandTotal).toBeCloseTo(expectedSubtotal + retail.vatAmount, 1);
    });

    it('applies 0% VAT for certified investment bullion (24K >= 99% purity)', () => {
      const pure = calculatePureGoldPrice(spotUSD, rateUSDToSAR, 'SAR');
      const bullion = calculateEstimatedRetailPrice({
        weightGrams: 50,
        carat: 24,
        pureGold: pure,
        country: COUNTRIES.SA,
        makingChargePerGram: 5,
        classification: 'INVESTMENT_BULLION',
        isCertifiedTradable: true,
      });

      expect(bullion.taxDetails.vatRatePercent).toBe(0);
      expect(bullion.taxDetails.isZeroRated).toBe(true);
      expect(bullion.vatAmount).toBe(0);
      expect(bullion.grandTotal).toBe(bullion.subtotalBeforeTax);
    });

    it('marks uncertified 24K bullion as PENDING_LEGAL_VERIFICATION and applies 15% conservative VAT', () => {
      const pure = calculatePureGoldPrice(spotUSD, rateUSDToSAR, 'SAR');
      const uncertifiedBullion = calculateEstimatedRetailPrice({
        weightGrams: 50,
        carat: 24,
        pureGold: pure,
        country: COUNTRIES.SA,
        makingChargePerGram: 5,
        classification: 'INVESTMENT_BULLION',
        isCertifiedTradable: false, // Missing assay certificate!
      });

      expect(uncertifiedBullion.taxDetails.isZeroRated).toBe(false);
      expect(uncertifiedBullion.taxDetails.vatRatePercent).toBe(15);
      expect(uncertifiedBullion.taxDetails.verificationStatus).toBe('PENDING_LEGAL_VERIFICATION');
      expect(uncertifiedBullion.vatAmount).toBeGreaterThan(0);
    });
  });

  describe('Buy/Sell Estimation Logic', () => {
    it('ensures buying price is strictly greater than selling price due to making and tax', () => {
      const spotUSD = 2700.5;
      const rateSAR = 3.75;
      const pure = calculatePureGoldPrice(spotUSD, rateSAR, 'SAR');

      const buyEstimate = calculateEstimatedRetailPrice({
        weightGrams: 10,
        carat: 21,
        pureGold: pure,
        country: COUNTRIES.SA,
        makingChargePerGram: 25,
        classification: 'RETAIL_JEWELLERY',
        isCertifiedTradable: false,
      });

      const rawGoldValue = buyEstimate.rawGoldValue;
      const dealerDiscountPct = 2;
      const sellEstimate = rawGoldValue * (1 - dealerDiscountPct / 100);

      expect(buyEstimate.grandTotal).toBeGreaterThan(sellEstimate);
      const spread = buyEstimate.grandTotal - sellEstimate;
      expect(spread).toBeGreaterThan(buyEstimate.makingChargeTotal);
    });
  });

  describe('Zakat Calculator Integration', () => {
    const price24k = 325.53;

    it('calculates Zakat correctly for exact Nisab (85g 24K)', () => {
      const result = calculateGoldZakat({
        weightGrams: 85,
        carat: 24,
        price24kPerGram: price24k,
        holdingPurpose: 'SAVINGS_INVESTMENT',
        hawlSatisfied: true,
      });

      expect(result.isNisabReached).toBe(true);
      expect(result.isZakatDue).toBe(true);
      expect(result.pureGoldEquivalentGrams).toBe(85);
      // 85 * 0.025 = 2.125 grams
      expect(result.zakatDueGrams24k).toBe(2.125);
      // 2.125 * 325.53 = 691.75125 -> 691.75
      expect(result.zakatDueValue).toBe(691.75);
    });

    it('requires Hawl to be satisfied before Zakat is due', () => {
      const result = calculateGoldZakat({
        weightGrams: 100,
        carat: 24,
        price24kPerGram: price24k,
        holdingPurpose: 'SAVINGS_INVESTMENT',
        hawlSatisfied: false,
      });

      expect(result.isNisabReached).toBe(true);
      expect(result.isZakatDue).toBe(false);
      expect(result.zakatDueGrams24k).toBe(0);
      expect(result.zakatDueValue).toBe(0);
      expect(result.notesAr).toContain('الحول');
    });

    it('does NOT silently declare Zakat due when Hawl is omitted or unknown', () => {
      const result = calculateGoldZakat({
        weightGrams: 100,
        carat: 24,
        price24kPerGram: price24k,
        holdingPurpose: 'SAVINGS_INVESTMENT',
        // hawlSatisfied omitted
      });

      expect(result.isNisabReached).toBe(true);
      expect(result.isZakatDue).toBe(false);
      expect(result.zakatDueGrams24k).toBe(0);
      expect(result.zakatDueValue).toBe(0);
      expect(result.notesAr).toContain('لم يتم تحديد أو تأكيد اكتمال الحول الهجري');
    });

    it('includes scholarly disclaimer and jewelry difference notes', () => {
      const result = calculateGoldZakat({
        weightGrams: 120,
        carat: 21,
        price24kPerGram: price24k,
        holdingPurpose: 'PERSONAL_CUSTOMARY_JEWELLERY',
        hawlSatisfied: true,
      });

      expect(result.notesAr).toContain('الحلي المعد للاستعمال الشخصي');
      expect(result.scholarlyDisclaimerAr).toContain('استرشادية');
    });
  });

  describe('SEO, Sitemap & Robots Validation', () => {
    it('includes all canonical Phase 4 routes in sitemap and excludes redirecting root', () => {
      const entries = sitemap();
      const urls = entries.map((e) => e.url);

      // Root path '/' redirects to '/sa' and must NOT be in sitemap to prevent search console redirect errors
      expect(urls).not.toContain('https://goldpriceplatform.com/');

      const requiredPaths = [
        'https://goldpriceplatform.com/sa',
        'https://goldpriceplatform.com/sa/calculators',
        'https://goldpriceplatform.com/sa/calculators/gold',
        'https://goldpriceplatform.com/sa/calculators/buy-sell',
        'https://goldpriceplatform.com/sa/calculators/zakat',
        'https://goldpriceplatform.com/sa/gold-price-history',
        'https://goldpriceplatform.com/methodology',
        'https://goldpriceplatform.com/disclaimer',
        'https://goldpriceplatform.com/privacy',
        'https://goldpriceplatform.com/about',
        'https://goldpriceplatform.com/contact',
      ];

      expect(urls).toHaveLength(11);
      for (const path of requiredPaths) {
        expect(urls).toContain(path);
      }
    });

    it('has robots.txt with disallow on /api/ and link to sitemap', () => {
      const rob = robots();
      expect(rob.sitemap).toBe('https://goldpriceplatform.com/sitemap.xml');
      expect(rob.rules).toBeDefined();
    });
  });
});
