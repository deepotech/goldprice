import { NextRequest, NextResponse } from 'next/server';
import { GoldAPIProvider } from '@/providers/gold-api.provider';
import { MetalsAPIProvider } from '@/providers/metals-api.provider';
import { getProviderHealthRepository } from '@/domain/monitoring/provider-health-factory';
import {
  resolveCurrentEnvironment,
  validateSimulationParam,
  SimulationBlockedInProductionError,
} from '@/domain/environment/environment-guard';

export async function GET(request: NextRequest): Promise<NextResponse>;
export async function GET(): Promise<NextResponse>;
export async function GET(request?: NextRequest): Promise<NextResponse> {
  try {
    if (request) {
      const { searchParams } = new URL(request.url);
      validateSimulationParam(searchParams.get('simulate'));
    }
    const goldApi = new GoldAPIProvider();
    const metalsApi = new MetalsAPIProvider();

    const [goldHealth, metalsHealth] = await Promise.all([
      goldApi.checkHealth(),
      metalsApi.checkHealth(),
    ]);

    const environment = resolveCurrentEnvironment();
    const healthRepo = getProviderHealthRepository();

    // Persist provider health observations
    try {
      await Promise.all([
        healthRepo.recordHealth({
          provider: goldHealth.providerName,
          status: goldHealth.isConfigured ? 'READY' : 'NOT_CONFIGURED',
          isConfigured: goldHealth.isConfigured,
          isAvailable: goldHealth.isAvailable,
          lastSuccessfulRequestAt: goldHealth.lastSuccessfulSync,
          consecutiveFailures: goldHealth.consecutiveFailures,
          lastLatencyMs: goldHealth.lastLatencyMs,
          environment,
          checkedAt: goldHealth.lastCheckedAt,
        }),
        healthRepo.recordHealth({
          provider: metalsHealth.providerName,
          status: metalsHealth.isConfigured ? 'READY' : 'NOT_CONFIGURED',
          isConfigured: metalsHealth.isConfigured,
          isAvailable: metalsHealth.isAvailable,
          lastSuccessfulRequestAt: metalsHealth.lastSuccessfulSync,
          consecutiveFailures: metalsHealth.consecutiveFailures,
          lastLatencyMs: metalsHealth.lastLatencyMs,
          environment,
          checkedAt: metalsHealth.lastCheckedAt,
        }),
      ]);
    } catch {
      // Persistence error in health probe is logged but does not block diagnostic response
    }

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      environment,
      providers: [
        {
          providerName: goldHealth.providerName,
          isConfigured: goldHealth.isConfigured,
          isAvailable: goldHealth.isAvailable,
          healthState: goldHealth.healthState,
          lastCheckedAt: goldHealth.lastCheckedAt,
          lastSuccessfulSync: goldHealth.lastSuccessfulSync,
          consecutiveFailures: goldHealth.consecutiveFailures,
          lastLatencyMs: goldHealth.lastLatencyMs,
          status: goldHealth.healthState,
        },
        {
          providerName: metalsHealth.providerName,
          isConfigured: metalsHealth.isConfigured,
          isAvailable: metalsHealth.isAvailable,
          healthState: metalsHealth.healthState,
          lastCheckedAt: metalsHealth.lastCheckedAt,
          lastSuccessfulSync: metalsHealth.lastSuccessfulSync,
          consecutiveFailures: metalsHealth.consecutiveFailures,
          lastLatencyMs: metalsHealth.lastLatencyMs,
          status: metalsHealth.healthState,
        },
      ],
    });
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
          code: 'HEALTH_CHECK_FAILED',
          message: (error as Error)?.message || 'Failed to inspect provider health',
        },
      },
      { status: 500 }
    );
  }
}
