import { NextRequest, NextResponse } from 'next/server';
import { getCountryByCode, SupportedCountryCode, SupportedCarat } from '@/config/countries.config';
import { defaultPriceHistoryRepository } from '@/domain/history/price-history-repository';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const countryParam = (searchParams.get('country') || 'SA').toUpperCase();
    const caratParam = searchParams.get('carat');
    const limitParam = parseInt(searchParams.get('limit') || '50', 10);
    const simulateParam = searchParams.get('simulate') === 'true';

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

    const safeLimit = Math.min(Math.max(1, isNaN(limitParam) ? 50 : limitParam), 200);

    const records = await defaultPriceHistoryRepository.getHistory({
      countryCode: country.code as SupportedCountryCode,
      carat: parsedCarat,
      limit: safeLimit,
      includeSimulated: simulateParam,
    });

    return NextResponse.json({
      success: true,
      data: {
        records,
        count: records.length,
        isSimulatedDataSet: simulateParam,
      },
    });
  } catch (error: unknown) {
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
