import { NextRequest, NextResponse } from 'next/server';
import { getCountryByCode, SupportedCountryCode } from '@/config/countries.config';
import { defaultPricingService } from '@/domain/pricing/pricing-service';
import {
  validateSimulationParam,
  SimulationBlockedInProductionError,
} from '@/domain/environment/environment-guard';
import {
  enforceApiRateLimit,
  getPublicPriceRateLimitConfig,
} from '@/lib/security/rate-limiter';

export async function GET(request: NextRequest) {
  try {
    const rateLimit = await enforceApiRateLimit(request, getPublicPriceRateLimitConfig());
    if (rateLimit.response) {
      return rateLimit.response;
    }

    const { searchParams } = new URL(request.url);
    const countryParam = (searchParams.get('country') || 'SA').toUpperCase();
    const currencyParam = searchParams.get('currency')?.trim().toUpperCase();
    const simulateParam = validateSimulationParam(searchParams.get('simulate'));

    const country = getCountryByCode(countryParam);
    if (!country) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_COUNTRY',
            message: `Unsupported country code '${countryParam}'. Supported codes: SA, AE, KW, EG, MA`,
          },
        },
        { status: 400 }
      );
    }

    if (currencyParam && !/^[A-Z]{3}$/.test(currencyParam)) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_CURRENCY',
            message: `Invalid currency code '${currencyParam}'. Expected 3-letter ISO 4217 code.`,
          },
        },
        { status: 400 }
      );
    }

    const result = await defaultPricingService.getCurrentPrices({
      countryCode: country.code as SupportedCountryCode,
      currencyCode: currencyParam,
      forceSimulation: simulateParam,
    });

    const fxMeta = result.prices.sourceMetadata.fxMetadata;

    return NextResponse.json({
      success: true,
      data: result.prices,
      meta: {
        status: result.status,
        provider: result.provider,
        cached: result.cached,
        isFallback: result.isFallback,
        hasAnomalyAlert: Boolean(result.anomalyReport),
        fxStatus: fxMeta?.fxFreshnessStatus ?? (result.status === 'SIMULATED' ? 'SIMULATED' : 'UNAVAILABLE'),
        fxProvider: fxMeta?.fxProvider ?? 'NONE',
        fxCached: fxMeta?.fxCached ?? false,
        fxConversionMethod: fxMeta?.fxConversionMethod ?? (result.status === 'SIMULATED' ? 'SIMULATED_FIXTURE' : 'UNAVAILABLE'),
      },
    }, { headers: rateLimit.headers });
  } catch (error: unknown) {
    if (error instanceof SimulationBlockedInProductionError) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'SIMULATION_NOT_ALLOWED',
            message: 'Simulation mode is not permitted in production environment',
          },
        },
        { status: 403 }
      );
    }

    const message = (error as Error)?.message || 'An unexpected error occurred';
    const isConfigOrOutage = message.includes('PRICE_DATA_UNAVAILABLE') || message.includes('NOT_CONFIGURED');

    return NextResponse.json(
      {
        success: false,
        error: {
          code: isConfigOrOutage ? 'PROVIDER_UNAVAILABLE' : 'PRICING_ENGINE_ERROR',
          message,
        },
      },
      { status: isConfigOrOutage ? 503 : 500 }
    );
  }
}
