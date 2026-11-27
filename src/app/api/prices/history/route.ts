import { NextRequest, NextResponse } from 'next/server';
import { getCountryByCode, SupportedCountryCode, SupportedCarat } from '@/config/countries.config';
import { getPriceHistoryRepository } from '@/domain/history/history-repository-factory';
import { DataEnvironment } from '@/domain/environment/types';
import {
  validateSimulationParam,
  SimulationBlockedInProductionError,
} from '@/domain/environment/environment-guard';
import {
  enforceApiRateLimit,
  getHistoryPriceRateLimitConfig,
} from '@/lib/security/rate-limiter';

export async function GET(request: NextRequest) {
  try {
    const rateLimit = await enforceApiRateLimit(request, getHistoryPriceRateLimitConfig());
    if (rateLimit.response) {
      return rateLimit.response;
    }

    const { searchParams } = new URL(request.url);
    const countryParam = (searchParams.get('country') || 'SA').toUpperCase();
    const caratParam = searchParams.get('carat');
    const limitParam = parseInt(searchParams.get('limit') || '50', 10);
    const offsetParam = parseInt(searchParams.get('offset') || '0', 10);
    const sinceParam = searchParams.get('since');
    const untilParam = searchParams.get('until');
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

    let parsedCarat: SupportedCarat | undefined;
    if (caratParam) {
      const c = parseInt(caratParam, 10);
      if (![24, 22, 21, 18, 14].includes(c)) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'INVALID_CARAT',
              message: `Invalid carat '${caratParam}'. Supported: 24, 22, 21, 18, 14`,
            },
          },
          { status: 400 }
        );
      }
      parsedCarat = c as SupportedCarat;
    }

    // Validate date range parameters if provided
    if (sinceParam && isNaN(new Date(sinceParam).getTime())) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_DATE_PARAMETER',
            message: `Invalid 'since' timestamp '${sinceParam}'. Must be valid ISO-8601 string.`,
          },
        },
        { status: 400 }
      );
    }

    if (untilParam && isNaN(new Date(untilParam).getTime())) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_DATE_PARAMETER',
            message: `Invalid 'until' timestamp '${untilParam}'. Must be valid ISO-8601 string.`,
          },
        },
        { status: 400 }
      );
    }

    const safeLimit = Math.min(Math.max(1, isNaN(limitParam) ? 50 : limitParam), 200);
    const safeOffset = Math.max(0, isNaN(offsetParam) ? 0 : offsetParam);
    const environment: DataEnvironment = simulateParam ? 'SIMULATED' : 'PRODUCTION';

    const repo = getPriceHistoryRepository();
    const records = await repo.getHistory({
      countryCode: country.code as SupportedCountryCode,
      carat: parsedCarat,
      limit: safeLimit,
      offset: safeOffset,
      sinceTimestamp: sinceParam ?? undefined,
      untilTimestamp: untilParam ?? undefined,
      includeSimulated: simulateParam,
      environment,
    });

    return NextResponse.json({
      success: true,
      data: {
        records,
        count: records.length,
        pagination: {
          limit: safeLimit,
          offset: safeOffset,
        },
        environment,
        isSimulatedDataSet: simulateParam,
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
          code: 'HISTORY_QUERY_FAILED',
          message: (error as Error)?.message || 'Failed to query historical price data',
        },
      },
      { status: 500 }
    );
  }
}
