import { NextResponse } from 'next/server';
import { GoldAPIProvider } from '@/providers/gold-api.provider';
import { MetalsAPIProvider } from '@/providers/metals-api.provider';

export async function GET() {
  try {
    const goldApi = new GoldAPIProvider();
    const metalsApi = new MetalsAPIProvider();

    const [goldHealth, metalsHealth] = await Promise.all([
      goldApi.checkHealth(),
      metalsApi.checkHealth(),
    ]);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      providers: [
        {
          providerName: goldHealth.providerName,
          isConfigured: goldHealth.isConfigured,
          isAvailable: goldHealth.isAvailable,
          lastCheckedAt: goldHealth.lastCheckedAt,
          lastSuccessfulSync: goldHealth.lastSuccessfulSync,
          consecutiveFailures: goldHealth.consecutiveFailures,
          lastLatencyMs: goldHealth.lastLatencyMs,
          status: goldHealth.isConfigured ? 'READY' : 'NOT_CONFIGURED',
        },
        {
          providerName: metalsHealth.providerName,
          isConfigured: metalsHealth.isConfigured,
          isAvailable: metalsHealth.isAvailable,
          lastCheckedAt: metalsHealth.lastCheckedAt,
          lastSuccessfulSync: metalsHealth.lastSuccessfulSync,
          consecutiveFailures: metalsHealth.consecutiveFailures,
          lastLatencyMs: metalsHealth.lastLatencyMs,
          status: metalsHealth.isConfigured ? 'READY' : 'NOT_CONFIGURED',
        },
      ],
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'HEALTH_CHECK_FAILED',
          message: (error as Error)?.message || 'Failed to inspect provider health',
        },
      },
      { status: 500 }
    );
  }
}
