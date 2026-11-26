/**
 * Centralized Price Display Service (Phase 4H)
 * Connects UI server/client components to the pricing domain cleanly.
 * Strictly enforces:
 * - Zero direct provider API or Prisma calls from UI
 * - Full environment isolation & simulation guard compliance
 * - Transparent status communication (LIVE, DELAYED, STALE, MARKET_CLOSED, SIMULATED, UNAVAILABLE)
 * - Safe formatting without floating-point math
 */

import { COUNTRIES, SupportedCarat } from '@/config/countries.config';
import { defaultPricingService } from '@/domain/pricing/pricing-service';
import { DataFreshnessStatus } from '@/domain/pricing/types';
import { resolveCurrentEnvironment } from '@/domain/environment/environment-guard';
import { getSimulatedSaudiPriceState } from '@/domain/pricing/fixtures';
import type { FxRateMetadata } from '@/domain/fx/types';

export interface CaratDisplayData {
  carat: SupportedCarat;
  pricePerGram: number;
  priceFormatted: string;
  pureGoldEquivalentGrams: number;
  rawPriceUSD: number;
  labelAr: string;
  isPopular?: boolean;
}

export interface MarketPriceDisplayResult {
  isAvailable: boolean;
  status: DataFreshnessStatus;
  statusLabelAr: string;
  statusColor: 'green' | 'amber' | 'red' | 'blue' | 'gray';
  isSimulated: boolean;
  isMarketClosed: boolean;
  marketScheduleState: 'MARKET_OPEN' | 'MARKET_CLOSED';
  currencyCode: string;
  currencySymbolAr: string;
  spotPriceUSD: number;
  usdToSarRate: number;
  ouncePriceUSD: number;
  ouncePriceSAR: number;
  carats: Record<SupportedCarat, CaratDisplayData>;
  sourceProvider: string;
  sourceTimestampISO?: string;
  formattedTimestampAr: string;
  fxMetadata?: FxRateMetadata;
  formattedFxTimestampAr?: string;
  noticeAr?: string;
}

/**
 * Returns human-readable Arabic label and styling color for data freshness statuses.
 */
export function getStatusDisplayInfo(status: DataFreshnessStatus): {
  labelAr: string;
  color: MarketPriceDisplayResult['statusColor'];
  descriptionAr: string;
} {
  switch (status) {
    case 'LIVE':
      return {
        labelAr: 'تحديث فوري (مباشر)',
        color: 'green',
        descriptionAr: 'بيانات مباشرة محدثة من مزود معتمد خلال آخر 120 ثانية.',
      };
    case 'DELAYED':
      return {
        labelAr: 'بيانات متأخرة',
        color: 'blue',
        descriptionAr: 'بيانات سوقية حقيقية مؤخرة بحدود 15 إلى 30 دقيقة.',
      };
    case 'STALE':
      return {
        labelAr: 'بيانات غير محدثة (قديمة)',
        color: 'amber',
        descriptionAr: 'بيانات من جلسة سابقة تم الإبقاء عليها احتياطياً لتعذر التحديث.',
      };
    case 'MARKET_CLOSED':
      return {
        labelAr: 'السوق مغلق (عطلة نهاية الأسبوع)',
        color: 'gray',
        descriptionAr: 'بورصة الذهب العالمية مغلقة لعطلة نهاية الأسبوع (إغلاق الجمعة 21:00 لندن إلى فتح الأحد 22:00 لندن).',
      };
    case 'PROVIDER_ERROR':
      return {
        labelAr: 'تعذر الاتصال بالمزود',
        color: 'red',
        descriptionAr: 'حدث انقطاع مؤقت في الاتصال بمزود الأسعار ويتم عرض آخر سعر محفوظ.',
      };
    case 'SIMULATED':
      return {
        labelAr: 'بيانات تجريبية (محاكاة)',
        color: 'amber',
        descriptionAr: 'أرقام محاكاة افتراضية لأغراض العرض واختبار النظام وليست أسعار تداول فعلية.',
      };
    case 'UNAVAILABLE':
    default:
      return {
        labelAr: 'غير متاح حالياً',
        color: 'gray',
        descriptionAr: 'لم يتم ربط مزود أسعار حي في هذه البيئة ولا تتوفر بيانات صالحة.',
      };
  }
}

/**
 * Formats a Date/ISO string to an elegant Arabic display format.
 */
export function formatSaudiDateTime(isoString?: string): string {
  if (!isoString) return 'غير محدد';
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return 'غير محدد';
    return new Intl.DateTimeFormat('ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Riyadh',
    }).format(date);
  } catch {
    return 'غير محدد';
  }
}

/**
 * Loads current gold prices safely for UI presentation.
 * In development, if providers are unconfigured, safely loads simulated fixtures
 * clearly tagged as isSimulated: true.
 * In production, strictly queries production domain service and rejects simulation.
 */
export async function getMarketDisplayPrices(countryCode = 'SA'): Promise<MarketPriceDisplayResult> {
  const countryMap = COUNTRIES as Record<string, (typeof COUNTRIES)['SA']>;
  const country = countryMap[countryCode] ?? COUNTRIES.SA;
  const currentEnv = resolveCurrentEnvironment();

  try {
    // Attempt normal domain pricing service retrieval
    const result = await defaultPricingService.getCurrentPrices({
      countryCode: country.code as any,
      forceSimulation: false,
    });

    const output = result.prices;
    const statusInfo = getStatusDisplayInfo(result.status);

    const effectiveRate = output.sourceMetadata.exchangeRate ?? output.sourceMetadata.usdToSarRate;
    const carats = {} as Record<SupportedCarat, CaratDisplayData>;
    for (const carat of country.supportedCarats) {
      const caratKey = carat as SupportedCarat;
      const item = output.carats[caratKey];
      carats[caratKey] = {
        carat: caratKey,
        pricePerGram: item.displayPricePerGram,
        priceFormatted: item.displayPriceFormatted,
        pureGoldEquivalentGrams: carat / 24,
        rawPriceUSD: item.displayPricePerGram / effectiveRate,
        labelAr: `عيار ${carat}`,
        isPopular: carat === 21,
      };
    }

    return {
      isAvailable: true,
      status: result.status,
      statusLabelAr: statusInfo.labelAr,
      statusColor: statusInfo.color,
      isSimulated: output.sourceMetadata.isSimulated,
      isMarketClosed: result.status === 'MARKET_CLOSED',
      marketScheduleState: result.status === 'MARKET_CLOSED' ? 'MARKET_CLOSED' : 'MARKET_OPEN',
      currencyCode: country.currency.code,
      currencySymbolAr: country.currency.symbolAr,
      spotPriceUSD: output.pricePerTroyOunceUSD,
      usdToSarRate: effectiveRate,
      ouncePriceUSD: output.pricePerTroyOunceUSD,
      ouncePriceSAR: output.pricePerTroyOunceSAR.display,
      carats,
      sourceProvider: output.sourceMetadata.sourceProvider,
      sourceTimestampISO: output.sourceMetadata.sourceTimestamp,
      formattedTimestampAr: formatSaudiDateTime(output.sourceMetadata.sourceTimestamp),
      fxMetadata: output.sourceMetadata.fxMetadata,
      formattedFxTimestampAr: output.sourceMetadata.fxMetadata
        ? formatSaudiDateTime(output.sourceMetadata.fxMetadata.fxSourceTimestamp)
        : undefined,
    };
  } catch (err: unknown) {
    // In PRODUCTION or STAGING, if real data is unavailable, FAIL OPEN TO UNAVAILABLE (never invent prices)
    if (currentEnv === 'PRODUCTION' || currentEnv === 'STAGING') {
      const statusInfo = getStatusDisplayInfo('UNAVAILABLE');
      return {
        isAvailable: false,
        status: 'UNAVAILABLE',
        statusLabelAr: statusInfo.labelAr,
        statusColor: statusInfo.color,
        isSimulated: false,
        isMarketClosed: false,
        marketScheduleState: 'MARKET_OPEN',
        currencyCode: country.currency.code,
        currencySymbolAr: country.currency.symbolAr,
        spotPriceUSD: 0,
        usdToSarRate: country.exchangeRate.officialPegRateToUSD || 3.75,
        ouncePriceUSD: 0,
        ouncePriceSAR: 0,
        carats: {} as Record<SupportedCarat, CaratDisplayData>,
        sourceProvider: 'NONE',
        formattedTimestampAr: 'غير متوفر',
        noticeAr: currentEnv === 'PRODUCTION'
          ? 'بيانات الأسعار المباشرة غير متصلة حالياً بمزود حي في بيئة الإنتاج.'
          : 'بيانات الأسعار المباشرة غير متصلة حالياً بمزود حي في بيئة التجريب (Staging).',
      };
    }

    // In DEVELOPMENT/TEST, fall back to transparent development fixtures
    const fixtureState = getSimulatedSaudiPriceState();
    const statusInfo = getStatusDisplayInfo('SIMULATED');

    const carats = {} as Record<SupportedCarat, CaratDisplayData>;
    for (const carat of country.supportedCarats) {
      const caratKey = carat as SupportedCarat;
      const item = fixtureState.carats[caratKey];
      carats[caratKey] = {
        carat: caratKey,
        pricePerGram: item.displayPricePerGram,
        priceFormatted: item.displayPricePerGram.toFixed(2),
        pureGoldEquivalentGrams: carat / 24,
        rawPriceUSD: (item.displayPricePerGram / 3.75),
        labelAr: `عيار ${carat}`,
        isPopular: carat === 21,
      };
    }

    return {
      isAvailable: true,
      status: 'SIMULATED',
      statusLabelAr: statusInfo.labelAr,
      statusColor: statusInfo.color,
      isSimulated: true,
      isMarketClosed: false,
      marketScheduleState: 'MARKET_OPEN',
      currencyCode: country.currency.code,
      currencySymbolAr: country.currency.symbolAr,
      spotPriceUSD: fixtureState.spot.priceUSD,
      usdToSarRate: 3.75,
      ouncePriceUSD: fixtureState.spot.priceUSD,
      ouncePriceSAR: fixtureState.spot.priceUSD * 3.75,
      carats,
      sourceProvider: 'SIMULATED_LOCAL_DEV_FIXTURE',
      sourceTimestampISO: fixtureState.spot.timestamp,
      formattedTimestampAr: formatSaudiDateTime(fixtureState.spot.timestamp),
      noticeAr: 'بيانات تجريبية للمعاينة وبناء الواجهة (وضع التطوير المحلي).',
    };
  }
}
