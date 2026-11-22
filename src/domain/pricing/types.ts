/**
 * Pricing Domain Definitions & Interfaces
 * Pure domain logic isolated from UI and external framework concerns.
 */

import { SupportedCarat } from '@/config/countries.config';

export type DataFreshnessStatus = 
  | 'LIVE'                 // Feed received within 120s while market open
  | 'WEEKEND_CLOSED'      // Official Friday close price during weekend
  | 'DELAYED'             // Market is open but feed is > 300s old
  | 'STALE_FALLBACK'       // Outage fallback to last trusted price
  | 'SIMULATED';          // Explicitly labeled mock data for development

export type ProductClassification = 
  | 'INVESTMENT_BULLION'  // Bars / Ingot >= 99% purity with recognized stamp
  | 'INVESTMENT_COIN'     // Government / Mint recognized bullion coins
  | 'RETAIL_JEWELLERY'    // Rings, necklaces, bangles, decorative items
  | 'SCRAP_GOLD';         // Used gold sold back to jeweller

export interface RawSpotPrice {
  symbol: 'XAU';
  priceUSD: number; // Spot price per Troy Ounce in USD
  source: string;   // e.g. 'GoldAPI.io', 'Metals-API'
  timestamp: string; // ISO 8601 UTC string
  latencyMs?: number;
}

export interface ExchangeRateInfo {
  currencyCode: string; // e.g. 'SAR'
  rateToUSD: number;    // e.g. 3.750000
  isPegged: boolean;
  source: string;       // e.g. 'Saudi Central Bank (SAMA)'
  timestamp: string;
}

export interface PureGoldPrice {
  rawPrice24kPerGram: number; // High precision float (>= 6 decimal places)
  displayPrice24kPerGram: number; // Rounded to 2 decimal places
  currencyCode: string;
}

export interface CaratPriceBreakdown {
  carat: SupportedCarat;
  purityFactor: number; // e.g. 21/24 = 0.875
  rawPricePerGram: number;
  displayPricePerGram: number;
}

export interface MakingChargeInfo {
  chargePerGram: number; // Average estimated making charge per gram
  isCustomizable: boolean;
  notesAr?: string;
}

export interface TaxClassificationResult {
  vatRatePercent: number; // 0.0 or 15.0 in SA
  isZeroRated: boolean;
  reasonAr: string;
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
