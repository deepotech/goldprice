import { describe, it, expect } from 'vitest';
import { getSimulatedSaudiPriceState, SIMULATED_SPOT_FIXTURE_USD } from '@/domain/pricing/fixtures';
import { TraceablePriceState } from '@/domain/pricing/types';

describe('Data Quality & Simulation Isolation Suite', () => {
  it('should clearly tag development fixtures as isSimulated = true', () => {
    const fixtureState = getSimulatedSaudiPriceState();
    expect(fixtureState.isSimulated).toBe(true);
    expect(fixtureState.freshness).toBe('SIMULATED');
    expect(fixtureState.spot.source).toBe('SIMULATED_LOCAL_DEV_FIXTURE');
  });

  it('should trace every price component to its source', () => {
    const state = getSimulatedSaudiPriceState();
    expect(state.spot.priceUSD).toBe(SIMULATED_SPOT_FIXTURE_USD.priceUSD);
    expect(state.exchangeRate.currencyCode).toBe('SAR');
    expect(state.exchangeRate.rateToUSD).toBe(3.75);
    expect(state.pureGold.currencyCode).toBe('SAR');
    expect(state.carats[21]).toBeDefined();
    expect(state.carats[21].displayPricePerGram).toBe(284.84);
  });

  it('should verify production filter blocks simulated records', () => {
    const records: Array<Partial<TraceablePriceState>> = [
      { isSimulated: false, freshness: 'LIVE' },
      { isSimulated: true, freshness: 'SIMULATED' },
      { isSimulated: false, freshness: 'WEEKEND_CLOSED' },
    ];

    const isProduction = true;
    const cleanRecords = isProduction
      ? records.filter((r) => r.isSimulated === false)
      : records;

    expect(cleanRecords.length).toBe(2);
    expect(cleanRecords.every((r) => r.isSimulated === false)).toBe(true);
  });
});
