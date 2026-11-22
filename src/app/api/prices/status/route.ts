import { NextRequest, NextResponse } from 'next/server';
import { getCountryByCode } from '@/config/countries.config';
import { isGlobalGoldMarketClosed } from '@/domain/status/data-status-manager';
import { defaultPricingService } from '@/domain/pricing/pricing-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const countryParam = (searchParams.get('country') || 'SA').toUpperCase();

    const country = getCountryByCode(countryParam);
    if (!country) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_COUNTRY',
            message: `Unsupported country code '${countryParam}'`,
          },
        },
        { status: 400 }
      );
    }

    const lastTick = defaultPricingService.getLastKnownValidTick();
    const marketClosed = isGlobalGoldMarketClosed();

    return NextResponse.json({
      success: true,
      data: {
        country: country.code,
        isGlobalMarketClosed: marketClosed,
        lastKnownObservation: lastTick
          ? {
              spotPriceUSD: lastTick.spotPriceUSD,
              provider: lastTick.providerName,
              sourceTimestamp: lastTick.sourceTimestamp,
              retrievalTimestamp: lastTick.retrievalTimestamp,
              ageSeconds: Math.floor(
                (Date.now() - new Date(lastTick.sourceTimestamp).getTime()) / 1000
              ),
            }
          : null,
        serverTimeUTC: new Date().toISOString(),
      },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'STATUS_CHECK_FAILED',
          message: (error as Error)?.message || 'Failed to check data status',
        },
      },
      { status: 500 }
    );
  }
}
