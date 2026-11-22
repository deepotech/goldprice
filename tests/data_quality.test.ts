import { describe, it, expect, beforeEach } from 'vitest';
import {
  validateCandidateTick,
  measureProviderDiscrepancy,
} from '@/domain/validation/data-validator';
import { AnomalyDetector } from '@/domain/anomaly/anomaly-detector';

describe('Tasks 4 & 5 — Data Quality, Validation & Anomaly Detection Suite', () => {
  const validCandidate = {
    spotPriceUSD: 2700.0,
    currency: 'USD',
    sourceTimestamp: '2026-11-22T12:00:00.000Z',
    retrievalTimestamp: '2026-11-22T12:00:01.000Z',
    usdToSarRate: 3.75,
    providerName: 'GoldAPI.io',
  };

  describe('Validation Layer (validateCandidateTick)', () => {
    it('approves a well-formed, fresh candidate tick', () => {
      const nowIso = new Date().toISOString();
      const result = validateCandidateTick({
        ...validCandidate,
        sourceTimestamp: nowIso,
        retrievalTimestamp: nowIso,
      });

      expect(result.isValid).toBe(true);
      expect(result.code).toBe('VALID');
      expect(result.validatedSpotUSD).toBe(2700.0);
      expect(result.validatedExchangeRate).toBe(3.75);
    });

    it('rejects non-finite, NaN, and negative spot prices', () => {
      const r1 = validateCandidateTick({ ...validCandidate, spotPriceUSD: -100 });
      expect(r1.isValid).toBe(false);
      expect(r1.code).toBe('PRICE_BELOW_MINIMUM');

      const r2 = validateCandidateTick({ ...validCandidate, spotPriceUSD: NaN });
      expect(r2.isValid).toBe(false);
      expect(r2.code).toBe('INVALID_PRICE_NON_FINITE');

      const r3 = validateCandidateTick({ ...validCandidate, spotPriceUSD: Infinity });
      expect(r3.isValid).toBe(false);
      expect(r3.code).toBe('INVALID_PRICE_NON_FINITE');
    });

    it('rejects spot prices exceeding sanity upper bound ($10,000)', () => {
      const result = validateCandidateTick({ ...validCandidate, spotPriceUSD: 12500 });
      expect(result.isValid).toBe(false);
      expect(result.code).toBe('PRICE_ABOVE_MAXIMUM');
    });

    it('rejects invalid or unsupported currencies', () => {
      const result = validateCandidateTick({ ...validCandidate, currency: 'EUR' });
      expect(result.isValid).toBe(false);
      expect(result.code).toBe('INVALID_CURRENCY');
    });

    it('rejects exchange rates outside valid corridor', () => {
      const result = validateCandidateTick({ ...validCandidate, usdToSarRate: 1.25 });
      expect(result.isValid).toBe(false);
      expect(result.code).toBe('INVALID_EXCHANGE_RATE');
    });

    it('rejects future timestamps beyond clock skew allowance', () => {
      const farFuture = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // +10m
      const result = validateCandidateTick({ ...validCandidate, sourceTimestamp: farFuture });
      expect(result.isValid).toBe(false);
      expect(result.code).toBe('FUTURE_TIMESTAMP');
    });

    it('rejects stale data older than max staleness limit', () => {
      const twoHoursAgo = new Date(Date.now() - 7200 * 1000).toISOString();
      const result = validateCandidateTick(
        { ...validCandidate, sourceTimestamp: twoHoursAgo },
        undefined,
        { maxAgeSeconds: 1800 }
      );
      expect(result.isValid).toBe(false);
      expect(result.code).toBe('STALE_DATA');
      expect(result.ageSeconds).toBeGreaterThan(1800);
    });

    it('detects duplicate observations', () => {
      const timestamp = new Date().toISOString();
      const lastKnown = {
        spotPriceUSD: 2700.0,
        sourceTimestamp: timestamp,
        retrievalTimestamp: timestamp,
        providerName: 'GoldAPI.io',
      };

      const result = validateCandidateTick(
        { ...validCandidate, spotPriceUSD: 2700.0, sourceTimestamp: timestamp },
        lastKnown
      );

      expect(result.isValid).toBe(true);
      expect(result.isDuplicate).toBe(true);
      expect(result.code).toBe('DUPLICATE_OBSERVATION');
    });
  });

  describe('Provider Disagreement Measurement', () => {
    it('classifies small spread (< 0.5%) as CONCORDANT', () => {
      const result = measureProviderDiscrepancy('GoldAPI', 2700.0, 'MetalsAPI', 2702.5);
      expect(result.discrepancyPercent).toBeLessThan(0.5);
      expect(result.classification).toBe('CONCORDANT');
      expect(result.isAcceptable).toBe(true);
    });

    it('classifies moderate spread (0.5% - 1.5%) as MINOR_VARIANCE', () => {
      const result = measureProviderDiscrepancy('GoldAPI', 2700.0, 'MetalsAPI', 2725.0);
      expect(result.discrepancyPercent).toBeGreaterThan(0.5);
      expect(result.discrepancyPercent).toBeLessThanOrEqual(1.5);
      expect(result.classification).toBe('MINOR_VARIANCE');
      expect(result.isAcceptable).toBe(true);
    });

    it('classifies large spread (> 3.5%) as MATERIAL_DISAGREEMENT requiring verification', () => {
      const result = measureProviderDiscrepancy('GoldAPI', 2700.0, 'MetalsAPI', 2850.0);
      expect(result.discrepancyPercent).toBeGreaterThan(3.5);
      expect(result.classification).toBe('MATERIAL_DISAGREEMENT');
      expect(result.isAcceptable).toBe(false);
    });
  });

  describe('Multi-Stage Anomaly Detection (AnomalyDetector)', () => {
    let detector: AnomalyDetector;

    beforeEach(() => {
      detector = new AnomalyDetector();
    });

    it('accepts initial tick as baseline (FIRST_TICK_ACCEPTED)', () => {
      const report = detector.evaluateTick({
        candidatePriceUSD: 2700.0,
        candidateTimestamp: '2026-11-22T12:00:00.000Z',
        providerName: 'GoldAPI.io',
      });

      expect(report.status).toBe('FIRST_TICK_ACCEPTED');
      expect(report.action).toBe('ACCEPT');
      expect(report.isAnomaly).toBe(false);
    });

    it('accepts normal market movement (<= 3.5%)', () => {
      const report = detector.evaluateTick({
        candidatePriceUSD: 2740.0, // +1.48%
        candidateTimestamp: '2026-11-22T12:05:00.000Z',
        providerName: 'GoldAPI.io',
        previousPriceUSD: 2700.0,
      });

      expect(report.status).toBe('NORMAL_ACCEPTED');
      expect(report.action).toBe('ACCEPT');
      expect(report.isAnomaly).toBe(false);
      expect(report.changePercent).toBe(1.481);
    });

    it('verifies and accepts legitimate market shock when secondary provider agrees', () => {
      // 5% market shock: 2700 -> 2835
      // Secondary provider quotes 2836 (diff 0.035% <= 0.8%)
      const report = detector.evaluateTick({
        candidatePriceUSD: 2835.0,
        candidateTimestamp: '2026-11-22T12:10:00.000Z',
        providerName: 'GoldAPI.io',
        previousPriceUSD: 2700.0,
        secondaryPriceUSD: 2836.0,
        secondaryProviderName: 'Metals-API',
      });

      expect(report.status).toBe('LEGITIMATE_MARKET_SHOCK');
      expect(report.action).toBe('ACCEPT_VERIFIED');
      expect(report.isAnomaly).toBe(true);
      expect(report.secondaryDiffPercent).toBeLessThanOrEqual(0.8);
    });

    it('rejects suspicious anomaly when secondary provider contradicts the jump', () => {
      // Primary jumps 6% to 2862, but secondary remains at 2702 (diff ~5.5% > 0.8%)
      const report = detector.evaluateTick({
        candidatePriceUSD: 2862.0,
        candidateTimestamp: '2026-11-22T12:15:00.000Z',
        providerName: 'GoldAPI.io',
        previousPriceUSD: 2700.0,
        secondaryPriceUSD: 2702.0,
        secondaryProviderName: 'Metals-API',
      });

      expect(report.status).toBe('ANOMALY_DISCORDANCE');
      expect(report.action).toBe('REJECT_SUSPICIOUS');
      expect(report.isAnomaly).toBe(true);
    });

    it('flags price for verification when high volatility occurs without secondary source', () => {
      // Primary jumps 4.5% with no secondary provider
      const report = detector.evaluateTick({
        candidatePriceUSD: 2821.5,
        candidateTimestamp: '2026-11-22T12:20:00.000Z',
        providerName: 'GoldAPI.io',
        previousPriceUSD: 2700.0,
      });

      expect(report.status).toBe('REQUIRING_VERIFICATION');
      expect(report.action).toBe('FLAG_FOR_VERIFICATION');
      expect(report.isAnomaly).toBe(true);
      // Preserves original audit records
      expect(detector.getAuditLog().length).toBe(1);
    });
  });
});
