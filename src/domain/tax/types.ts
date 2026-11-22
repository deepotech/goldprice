/**
 * Tax Domain Definitions & Contracts (Task 9 - Tax Separation)
 * Decouples VAT evaluation completely from raw spot and carat pricing.
 */

import { SupportedCarat, SupportedCountryCode } from '@/config/countries.config';

export type ProductTaxClassification =
  | 'INVESTMENT_BULLION' // Bars/Ingots with recognized stamp, purity >= 99%
  | 'INVESTMENT_COIN'    // Sovereign/Mint investment coins
  | 'RETAIL_JEWELLERY'   // Rings, bangles, necklaces, manufactured ornaments
  | 'SCRAP_GOLD';        // Unworked / recycled gold sold to jewellers

export type TaxLegalStatus =
  | 'CONFIRMED'                  // Clear, unequivocal regulatory article applies
  | 'PENDING_LEGAL_VERIFICATION'; // Conditional rule awaiting merchant certification

export interface VatEvaluationInput {
  countryCode: SupportedCountryCode;
  classification: ProductTaxClassification;
  carat: SupportedCarat;
  hasPurityCertificate?: boolean;
  isTradableMarketStandard?: boolean;
}

export interface VatEvaluationResult {
  vatRatePercent: number;
  isZeroRated: boolean;
  legalStatus: TaxLegalStatus;
  legalBasisAr: string;
  notesAr: string;
}

export interface RetailOrderPricingInput {
  weightGrams: number;
  carat: SupportedCarat;
  rawGoldPricePerGram: number;
  makingChargePerGram: number;
  classification: ProductTaxClassification;
  countryCode: SupportedCountryCode;
  hasPurityCertificate?: boolean;
  isTradableMarketStandard?: boolean;
}

export interface RetailOrderPricingResult {
  weightGrams: number;
  carat: SupportedCarat;
  classification: ProductTaxClassification;
  rawGoldValue: number;
  makingChargeTotal: number;
  subtotalBeforeTax: number;
  vatRatePercent: number;
  vatAmount: number;
  grandTotal: number;
  pricePerGramTotal: number;
  isZeroRated: boolean;
  legalStatus: TaxLegalStatus;
  legalBasisAr: string;
}
