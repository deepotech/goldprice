import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryPriceHistoryRepository } from '@/domain/history/price-history-repository';
import { PriceHistoryRecord } from '@/domain/history/types';

describe('Task 7 — Price History Persistence & Isolation Suite', () => {
  let repository: InMemoryPriceHistoryRepository;

  beforeEach(() => {
    repository = new InMemoryPriceHistoryRepository();
  });

  const baseRecord: Omit<PriceHistoryRecord, 'id'> = {
    countryCode: 'SA',
    carat: 21,
    pricePerGram: 284.84,
    currency: 'SAR',
    spotPriceUSD: 2700.0,
    exchangeRateToUSD: 3.75,
    provider: 'GoldAPI.io',
    sourceTimestamp: '2026-11-22T10:00:00.000Z',
    retrievalTimestamp: '2026-11-22T10:00:01.000Z',
    validationStatus: 'VALIDATED',
    isSimulated: false,
  };

  it('saves and retrieves historical observations preserving all audit metadata', async () => {
    const saved = await repository.saveRecord(baseRecord);

    expect(saved.id).toBeDefined();
    expect(saved.carat).toBe(21);
    expect(saved.pricePerGram).toBe(284.84);
    expect(saved.spotPriceUSD).toBe(2700.0);
    expect(saved.exchangeRateToUSD).toBe(3.75);
    expect(saved.provider).toBe('GoldAPI.io');
    expect(saved.validationStatus).toBe('VALIDATED');
    expect(saved.isSimulated).toBe(false);

    const history = await repository.getHistory({ countryCode: 'SA', carat: 21 });
    expect(history.length).toBe(1);
    expect(history[0].id).toBe(saved.id);
  });

  it('enforces strict data isolation: simulated history is never mixed with production history', async () => {
    // 1. Save 2 real production observations
    await repository.saveRecord({
      ...baseRecord,
      sourceTimestamp: '2026-11-22T09:00:00.000Z',
      isSimulated: false,
    });
    await repository.saveRecord({
      ...baseRecord,
      sourceTimestamp: '2026-11-22T10:00:00.000Z',
      isSimulated: false,
    });

    // 2. Save 3 simulated development observations
    await repository.saveRecord({
      ...baseRecord,
      provider: 'SIMULATED_FIXTURE',
      sourceTimestamp: '2026-11-22T11:00:00.000Z',
      isSimulated: true,
    });
    await repository.saveRecord({
      ...baseRecord,
      provider: 'SIMULATED_FIXTURE',
      sourceTimestamp: '2026-11-22T12:00:00.000Z',
      isSimulated: true,
    });
    await repository.saveRecord({
      ...baseRecord,
      provider: 'SIMULATED_FIXTURE',
      sourceTimestamp: '2026-11-22T13:00:00.000Z',
      isSimulated: true,
    });

    // 3. Query production history (default includeSimulated: false)
    const prodHistory = await repository.getHistory({
      countryCode: 'SA',
      includeSimulated: false,
    });

    expect(prodHistory.length).toBe(2);
    expect(prodHistory.every((r) => r.isSimulated === false)).toBe(true);
    expect(prodHistory.every((r) => r.provider === 'GoldAPI.io')).toBe(true);

    // 4. Query simulated history explicitly
    const simHistory = await repository.getHistory({
      countryCode: 'SA',
      includeSimulated: true,
    });

    expect(simHistory.length).toBe(3);
    expect(simHistory.every((r) => r.isSimulated === true)).toBe(true);
    expect(simHistory.every((r) => r.provider === 'SIMULATED_FIXTURE')).toBe(true);
  });

  it('supports batch observation storage and sorting by sourceTimestamp descending', async () => {
    const batch: Array<Omit<PriceHistoryRecord, 'id'>> = [
      { ...baseRecord, carat: 24, pricePerGram: 325.53, sourceTimestamp: '2026-11-22T08:00:00Z' },
      { ...baseRecord, carat: 22, pricePerGram: 298.40, sourceTimestamp: '2026-11-22T10:00:00Z' },
      { ...baseRecord, carat: 18, pricePerGram: 244.14, sourceTimestamp: '2026-11-22T09:00:00Z' },
    ];

    await repository.saveBatch(batch);

    const history = await repository.getHistory({ countryCode: 'SA' });
    expect(history.length).toBe(3);
    // Verified sorted descending by timestamp
    expect(history[0].sourceTimestamp).toBe('2026-11-22T10:00:00Z');
    expect(history[1].sourceTimestamp).toBe('2026-11-22T09:00:00Z');
    expect(history[2].sourceTimestamp).toBe('2026-11-22T08:00:00Z');
  });
});
