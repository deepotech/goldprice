/**
 * Zakat Calculation Domain Contracts (Phase 4E)
 * Implements Islamic Jurisprudence (Fiqh) gold Zakat calculation principles
 * with configurable Nisab and Hawl tracking, decoupled from UI components.
 */

import { SupportedCarat } from '@/config/countries.config';

/**
 * Gold holding intention / classification:
 * - SAVINGS_INVESTMENT: Bullion, coins, savings held as wealth store (Zakatable if Nisab & Hawl met).
 * - TRADE_INVENTORY: Jeweler stock or commercial trading goods (Zakatable as 'Urud al-Tijarah).
 * - PERSONAL_CUSTOMARY_JEWELLERY: Customary personal jewelry for permissible wear
 *   (Subject to scholarly disagreement; calculation provided optionally with clear disclaimer).
 */
export type GoldHoldingPurpose =
  | 'SAVINGS_INVESTMENT'
  | 'TRADE_INVENTORY'
  | 'PERSONAL_CUSTOMARY_JEWELLERY';

export interface ZakatCalculationInput {
  weightGrams: number;
  carat: SupportedCarat;
  price24kPerGram: number; // Current 24K price in local currency
  currencyCode?: string; // Default: 'SAR'
  holdingPurpose?: GoldHoldingPurpose; // Default: 'SAVINGS_INVESTMENT'
  hawlSatisfied?: boolean; // Has one full lunar year (Hawl) passed? Default: true
  customNisabGrams24k?: number; // Configurable Nisab baseline (default: 85g pure 24K gold)
}

export interface ZakatCalculationResult {
  weightGrams: number;
  carat: SupportedCarat;
  holdingPurpose: GoldHoldingPurpose;
  purityFactor: number; // carat / 24
  pureGoldEquivalentGrams: number; // weightGrams * (carat / 24)
  nisabGramsReference: number; // Reference Nisab (85g 24K)
  nisabValueLocalCurrency: number; // 85 * price24kPerGram
  isNisabReached: boolean; // pureGoldEquivalentGrams >= nisabGramsReference
  hawlSatisfied: boolean;
  isZakatDue: boolean; // isNisabReached && hawlSatisfied (and purpose eligible)
  zakatRatePercent: number; // 2.5% (one fortieth)
  zakatDueGrams24k: number; // pureGoldEquivalentGrams * 0.025 (if due)
  zakatDueValue: number; // zakatDueGrams24k * price24kPerGram
  currencyCode: string;
  notesAr: string;
  scholarlyDisclaimerAr: string;
}
