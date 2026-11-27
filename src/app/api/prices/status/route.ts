import { NextRequest, NextResponse } from 'next/server';
import { getCountryByCode } from '@/config/countries.config';
import {
  isGlobalGoldMarketClosed,
  evaluateMarketAndDataStatus,
  getLondonMarketTime,
} from '@/domain/status/data-status-manager';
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
    const simulateParam = validateSimulationParam(searchParams.get('simulate'));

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
    const londonTime = getLondonMarketTime();

    const detailedStatus = evaluateMarketAndDataStatus({
      isSimulated: simulateParam,
      hasProviderError: false,
      hasValidData: Boolean(lastTick),
      sourceTimestamp: lastTick?.sourceTimestamp,
    });

    return NextResponse.json({
      success: true,
      data: {
        country: country.code,
        isGlobalMarketClosed: marketClosed,
        marketSchedule: {
          isOpen: !marketClosed,
          isBST: londonTime.isBST,
          londonTime: `${londonTime.hour.toString().padStart(2, '0')}:${londonTime.minute.toString().padStart(2, '0')} ${londonTime.timeZoneString}`,
          scheduleRule: 'Friday 21:00 London close to Sunday 22:00 London open',
        },
        dataQualityState: detailedStatus.dataQualityState,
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
