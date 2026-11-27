import { NextRequest, NextResponse } from 'next/server';
import { getCountryByCode, SupportedCountryCode } from '@/config/countries.config';
import {
  defaultCronRefreshService,
  verifyCronAuthorization,
} from '@/domain/ingestion/cron-refresh.service';
import { recordMonitoringEvent } from '@/lib/monitoring/logger';

async function handleCronRefresh(request: NextRequest): Promise<NextResponse> {
  const authResult = verifyCronAuthorization(request.headers.get('authorization'));
  if (!authResult.authorized) {
    recordMonitoringEvent('internal_auth_failure', 'warn', {
      route: '/api/cron/refresh',
      code: authResult.reason ?? 'UNAUTHORIZED',
      message: 'Rejected unauthorized cron refresh attempt',
    });

    const isMisconfigured = authResult.reason === 'MISSING_SECRET_CONFIG';
    return NextResponse.json(
      {
        success: false,
        error: {
          code: isMisconfigured ? 'CRON_NOT_CONFIGURED' : 'UNAUTHORIZED',
          message: isMisconfigured
            ? 'Scheduled refresh is not configured'
            : 'Unauthorized',
        },
      },
      {
        status: isMisconfigured ? 503 : 401,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const countryParam = (searchParams.get('country') || 'SA').trim().toUpperCase();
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
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const forceFx = searchParams.get('forceFx') === 'true';
  const refreshResult = await defaultCronRefreshService.runRefresh({
    countryCode: country.code as SupportedCountryCode,
    forceFx,
  });

  return NextResponse.json(
    {
      success: refreshResult.success,
      data: refreshResult,
    },
    {
      status: refreshResult.success ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}

export async function GET(request: NextRequest) {
  return handleCronRefresh(request);
}

export async function POST(request: NextRequest) {
  return handleCronRefresh(request);
}
