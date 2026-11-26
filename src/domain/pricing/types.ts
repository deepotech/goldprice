/**
 * Pricing Domain Definitions & Interfaces
 * Pure domain logic isolated from UI and external framework concerns.
 */

import { SupportedCarat } from '@/config/countries.config';
import type { FxRateMetadata } from '@/domain/fx/types';

/**
 * Explicit System Data Freshness States (Phase 2 Specification)
 * Strictly derived from actual source data, network latency, and market schedules.
 */
export type DataFreshnessStatus =
  | 'LIVE'            // Fresh feed received within <= 120s while global market is open
  | 'DELAYED'         // Market open, but feed is older than 120s and <= 1800s (30m)
  | 'STALE'           // Feed older than 1800s (30m), retained as emergency fallback
  | 'MARKET_CLOSED'   // Official weekend close (Friday 21:00 UTC to Sunday 22:00 UTC)
  | 'PROVIDER_ERROR'  // Primary provider failed, backup engaged or error logged
  | 'SIMULATED'       // Explicitly flagged synthetic mock data (development/testing only)
  | 'UNAVAILABLE';    // No live, cached, or fallback price available

/**
 * Backward compatibility alias
 */
export type DataStatus = DataFreshnessStatus;

export type ProductClassification =
  | 'INVESTMENT_BULLION'  // Bars / Ingot >= 99% purity with recognized stamp
  | 'INVESTMENT_COIN'     // Government / Mint recognized bullion coins
  | 'RETAIL_JEWELLERY'    // Rings, necklaces, bangles, decorative items
  | 'SCRAP_GOLD';         // Used gold sold back to jeweller

/**
 * Raw Spot Price representation from an upstream provider
 */
export interface RawSpotPrice {
  symbol: 'XAU';
  priceUSD: number;       // Spot price per Troy Ounce in USD
  source: string;         // e.g. 'GoldAPI.io', 'Metals-API'
  timestamp: string;      // ISO 8601 UTC source timestamp
  retrievalTimestamp?: string; // ISO 8601 UTC timestamp when our server received it
  latencyMs?: number;
}

export interface ExchangeRateInfo {
  currencyCode: string;   // e.g. 'SAR'
  rateToUSD: number;      // e.g. 3.750000
  isPegged: boolean;
  source: string;         // e.g. 'Saudi Central Bank (SAMA)'
  timestamp: string;
}

export interface PureGoldPrice {
  rawPrice24kPerGram: number;     // Intermediate precision (8 decimals)
  displayPrice24kPerGram: number; // Rounded half-up (2 decimals)
  currencyCode: string;
}

export interface CaratPriceBreakdown {
  carat: SupportedCarat;
  purityFactor: number;           // e.g. 21/24 = 0.875
  rawPricePerGram: number;        // Intermediate precision (8 decimals)
  displayPricePerGram: number;    // Rounded half-up (2 decimals)
}

/**
 * Task 2 Pricing Engine Input Contract
 */
export interface PricingEngineInput {
  spotPriceUSD: number;
  spotPriceCurrency: 'USD';
  usdToSarRate: number;
  targetCurrency?: string;
  displayDecimals?: number;
  sourceProvider: string;
  sourceTimestamp: string;
  retrievalTimestamp: string;
  dataStatus: DataFreshnessStatus;
  isSimulated: boolean;
  fxMetadata?: FxRateMetadata;
  metadata?: Record<string, unknown>;
}

/**
 * Task 2 Carat Item Output
 */
export interface CaratCalculationOutput {
  carat: SupportedCarat;
  purityFactor: number;
  rawPricePerGram: number;
  displayPricePerGram: number;
  displayPriceFormatted: string;
}

/**
 * Task 2 Pricing Engine Comprehensive Output Contract
 */
export interface PricingEngineOutput {
  currency: string;
  pricePerTroyOunceUSD: number;
  pricePerTroyOunceLocal?: {
    raw: number;
    display: number;
    displayFormatted: string;
  };
  pricePerTroyOunceSAR: {
    raw: number;
    display: number;
    displayFormatted: string;
  };
  carats: {
    24: CaratCalculationOutput;
    22: CaratCalculationOutput;
    21: CaratCalculationOutput;
    18: CaratCalculationOutput;
    14: CaratCalculationOutput;
  };
  calculationTimestamp: string;
  dataFreshnessStatus: DataFreshnessStatus;
  sourceMetadata: {
    sourceProvider: string;
    sourceTimestamp: string;
    retrievalTimestamp: string;
    isSimulated: boolean;
    usdToSarRate: number;
    exchangeRate?: number;
    fxMetadata?: FxRateMetadata;
  };
}

export interface MakingChargeInfo {
  chargePerGram: number;
  isCustomizable: boolean;
  notesAr?: string;
}

export interface TaxClassificationResult {
  vatRatePercent: number;
  isZeroRated: boolean;
  reasonAr: string;
  verificationStatus?: 'CONFIRMED' | 'PENDING_LEGAL_VERIFICATION';
}

export interface FinalEstimatedRetailPrice {
  weightGrams: number;
  carat: SupportedCarat;
  classification: ProductClassification;
  rawGoldValue: number;
  makingChargeTotal: number;
  subtotalBeforeTax: number;
  vatAmount: number;
  grandTotal: number;
  currencyCode: string;
  pricePerGramTotal: number;
  taxDetails: TaxClassificationResult;
}

export interface TraceablePriceState {
  spot: RawSpotPrice;
  exchangeRate: ExchangeRateInfo;
  pureGold: PureGoldPrice;
  carats: Record<SupportedCarat, CaratPriceBreakdown>;
  freshness: DataFreshnessStatus;
  isSimulated: boolean;
  environment: 'DEVELOPMENT' | 'STAGING' | 'PRODUCTION';
  lastSuccessfulUpdate: string;
}
