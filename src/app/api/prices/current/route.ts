import { NextRequest, NextResponse } from 'next/server';
import { getCountryByCode, SupportedCountryCode } from '@/config/countries.config';
import { defaultPricingService } from '@/domain/pricing/pricing-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const countryParam = (searchParams.get('country') || 'SA').toUpperCase();
    const simulateParam = searchParams.get('simulate') === 'true';

    const country = getCountryByCode(countryParam);
    if (!country) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_COUNTRY',
            message: `Unsupported country code '${countryParam}'. Supported codes: SA, AE, KW, EG`,
          },
        },
        { status: 400 }
      );
    }

    const result = await defaultPricingService.getCurrentPrices({
      countryCode: country.code as SupportedCountryCode,
      forceSimulation: simulateParam,
    });

    return NextResponse.json({
      success: true,
      data: result.prices,
      meta: {
        status: result.status,
        provider: result.provider,
        cached: result.cached,
        isFallback: result.isFallback,
        hasAnomalyAlert: Boolean(result.anomalyReport),
      },
    });
  } catch (error: unknown) {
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
