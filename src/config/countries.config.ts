/**
 * Multi-Country Architecture Configuration
 * Defines locale, currency, exchange rate, and tax display rules per country.
 */

export type SupportedCountryCode = 'SA' | 'AE' | 'KW' | 'EG' | 'MA';
export type SupportedCarat = 24 | 22 | 21 | 18 | 14;

export interface CountryDisplaySettings {
  flagEmoji: string;
  primaryCarat: SupportedCarat; // The most popular local carat (e.g. 21 in SA/EG)
  showPerOunce: boolean;
  showBullionDirectly: boolean;
  disclaimerTextAr: string;
}

export interface VatConfiguration {
  isVatEnabled: boolean;
  standardRatePercent: number;
  qualifyingInvestmentBullionZeroRated: boolean;
  minimumPurityForZeroRating: number; // e.g. 99.0%
  indicativeNoticeAr: string;
}

export interface CountryConfig {
  code: SupportedCountryCode;
  slug: string; // Used in URL routes: 'sa', 'ae', etc.
  nameAr: string;
  nameEn: string;
  locale: string;
  direction: 'rtl' | 'ltr';
  currency: {
    code: string;
    symbolAr: string;
    symbolEn: string;
    fractionDigits: number;
  };
  exchangeRate: {
    isPeggedToUSD: boolean;
    officialPegRateToUSD?: number; // e.g. 3.75 for SAR, 3.6725 for AED
    sourceName: string;
  };
  supportedCarats: readonly SupportedCarat[];
  vat: VatConfiguration;
  display: CountryDisplaySettings;
  isActive: boolean; // Only true for SA in initial MVP
}

export const COUNTRIES: Record<SupportedCountryCode, CountryConfig> = {
  SA: {
    code: 'SA',
    slug: 'sa',
    nameAr: 'المملكة العربية السعودية',
    nameEn: 'Saudi Arabia',
    locale: 'ar-SA',
    direction: 'rtl',
    currency: {
      code: 'SAR',
      symbolAr: 'ر.س',
      symbolEn: 'SAR',
      fractionDigits: 2,
    },
    exchangeRate: {
      isPeggedToUSD: true,
      officialPegRateToUSD: 3.750000,
      sourceName: 'البنك المركزي السعودي (ساما)',
    },
    supportedCarats: [24, 22, 21, 18, 14] as const,
    vat: {
      isVatEnabled: true,
      standardRatePercent: 15.0,
      qualifyingInvestmentBullionZeroRated: true,
      minimumPurityForZeroRating: 99.0,
      indicativeNoticeAr: 'تخضع المشغولات لضريبة 15%، بينما تُعفى السبائك الاستثمارية المطابقة للمواصفات بنسبة 0% وفق لوائح ZATCA.',
    },
    display: {
      flagEmoji: '🇸🇦',
      primaryCarat: 21,
      showPerOunce: true,
      showBullionDirectly: true,
      disclaimerTextAr: 'الأسعار المعروضة استرشادية مبنية على أسعار بورصة الذهب العالمية، وتختلف أسعار المحلات باختلاف المصنعية والشركة.',
    },
    isActive: true,
  },

  // Future Extensible Configurations (Inactive in MVP)
  AE: {
    code: 'AE',
    slug: 'ae',
    nameAr: 'الإمارات العربية المتحدة',
    nameEn: 'United Arab Emirates',
    locale: 'ar-AE',
    direction: 'rtl',
    currency: {
      code: 'AED',
      symbolAr: 'د.إ',
      symbolEn: 'AED',
      fractionDigits: 2,
    },
    exchangeRate: {
      isPeggedToUSD: true,
      officialPegRateToUSD: 3.672500,
      sourceName: 'مصرف الإمارات المركزي',
    },
    supportedCarats: [24, 22, 21, 18] as const,
    vat: {
      isVatEnabled: true,
      standardRatePercent: 5.0,
      qualifyingInvestmentBullionZeroRated: true,
      minimumPurityForZeroRating: 99.0,
      indicativeNoticeAr: 'تخضع المشغولات لضريبة 5%، وتُعفى السبائك الاستثمارية المؤهلة بنسبة 0%.',
    },
    display: {
      flagEmoji: '🇦🇪',
      primaryCarat: 22,
      showPerOunce: true,
      showBullionDirectly: true,
      disclaimerTextAr: 'الأسعار استرشادية بناءً على مركز دبي للذهب والسلع والبورصة العالمية.',
    },
    isActive: false, // Inactive in Phase 1
  },

  KW: {
    code: 'KW',
    slug: 'kw',
    nameAr: 'دولة الكويت',
    nameEn: 'Kuwait',
    locale: 'ar-KW',
    direction: 'rtl',
    currency: {
      code: 'KWD',
      symbolAr: 'د.ك',
      symbolEn: 'KWD',
      fractionDigits: 3,
    },
    exchangeRate: {
      isPeggedToUSD: false,
      sourceName: 'بنك الكويت المركزي',
    },
    supportedCarats: [24, 22, 21, 18] as const,
    vat: {
      isVatEnabled: false,
      standardRatePercent: 0.0,
      qualifyingInvestmentBullionZeroRated: true,
      minimumPurityForZeroRating: 99.0,
      indicativeNoticeAr: 'لا تطبق ضريبة قيمة مضافة على الذهب في دولة الكويت.',
    },
    display: {
      flagEmoji: '🇰🇼',
      primaryCarat: 21,
      showPerOunce: true,
      showBullionDirectly: true,
      disclaimerTextAr: 'الأسعار استرشادية وفق سوق الذهب الكويتي والبورصة العالمية.',
    },
    isActive: false, // Inactive in Phase 1
  },

  EG: {
    code: 'EG',
    slug: 'eg',
    nameAr: 'جمهورية مصر العربية',
    nameEn: 'Egypt',
    locale: 'ar-EG',
    direction: 'rtl',
    currency: {
      code: 'EGP',
      symbolAr: 'ج.م',
      symbolEn: 'EGP',
      fractionDigits: 2,
    },
    exchangeRate: {
      isPeggedToUSD: false,
      sourceName: 'البنك المركزي المصري',
    },
    supportedCarats: [24, 21, 18, 14] as const,
    vat: {
      isVatEnabled: true,
      standardRatePercent: 14.0,
      qualifyingInvestmentBullionZeroRated: false,
      minimumPurityForZeroRating: 99.0,
      indicativeNoticeAr: 'تطبق رسوم الدمغة وضريبة القيمة المضافة وفق تعليمات مصلحة الضرائب المصرية.',
    },
    display: {
      flagEmoji: '🇪🇬',
      primaryCarat: 21,
      showPerOunce: true,
      showBullionDirectly: true,
      disclaimerTextAr: 'الأسعار تعتمد على تحديثات سوق الصاغة المصري.',
    },
    isActive: false, // Inactive in Phase 1
  },

  MA: {
    code: 'MA',
    slug: 'ma',
    nameAr: 'المملكة المغربية',
    nameEn: 'Morocco',
    locale: 'ar-MA',
    direction: 'rtl',
    currency: {
      code: 'MAD',
      symbolAr: 'د.م',
      symbolEn: 'MAD',
      fractionDigits: 2,
    },
    exchangeRate: {
      isPeggedToUSD: false,
      sourceName: 'بنك المغرب (مرجع FX يومي)',
    },
    supportedCarats: [24, 22, 21, 18, 14] as const,
    vat: {
      isVatEnabled: true,
      standardRatePercent: 20.0,
      qualifyingInvestmentBullionZeroRated: false,
      minimumPurityForZeroRating: 99.0,
      indicativeNoticeAr: 'تطبق الضرائب والرسوم المحلية وفق اللوائح المغربية المعمول بها.',
    },
    display: {
      flagEmoji: '🇲🇦',
      primaryCarat: 18,
      showPerOunce: true,
      showBullionDirectly: true,
      disclaimerTextAr: 'الأسعار المعروضة استرشادية مبنية على السعر العالمي وسعر الصرف اليومي، وتختلف أسعار الصاغة باختلاف المصنعية والضرائب.',
    },
    isActive: false, // Inactive in MVP UI; supported for multi-currency BFF verification
  },
};

export const DEFAULT_COUNTRY: CountryConfig = COUNTRIES.SA;

export function getCountryBySlug(slug: string): CountryConfig | undefined {
  const normalized = slug.toLowerCase();
  return Object.values(COUNTRIES).find((c) => c.slug === normalized);
}

export function getCountryByCode(code: string): CountryConfig | undefined {
  const normalized = code.toUpperCase() as SupportedCountryCode;
  return COUNTRIES[normalized];
}
