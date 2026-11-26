import { NextRequest, NextResponse } from 'next/server';
import { GoldApiComProvider } from '@/providers/gold-api-com.provider';
import { GoldAPIProvider } from '@/providers/gold-api.provider';
import { MetalsAPIProvider } from '@/providers/metals-api.provider';
import { ExchangeRateApiProvider } from '@/providers/exchangerate-api.provider';
import { FrankfurterFxProvider } from '@/providers/frankfurter.provider';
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
    const goldApiCom = new GoldApiComProvider();
    const goldApi = new GoldAPIProvider();
    const metalsApi = new MetalsAPIProvider();
    const exchangeRateApi = new ExchangeRateApiProvider();
    const frankfurter = new FrankfurterFxProvider();

    const [goldApiComHealth, goldHealth, metalsHealth, exchangeRateHealth, frankfurterHealth] =
      await Promise.all([
        goldApiCom.checkHealth(),
        goldApi.checkHealth(),
        metalsApi.checkHealth(),
        exchangeRateApi.checkHealth(),
        frankfurter.checkHealth(),
      ]);

    const environment = resolveCurrentEnvironment();
    const healthRepo = getProviderHealthRepository();

    // Persist provider health observations
    try {
      await Promise.all(
        [goldApiComHealth, goldHealth, metalsHealth].map((h) =>
          healthRepo.recordHealth({
            provider: h.providerName,
            status: h.isConfigured ? 'READY' : 'NOT_CONFIGURED',
            isConfigured: h.isConfigured,
            isAvailable: h.isAvailable,
            lastSuccessfulRequestAt: h.lastSuccessfulSync,
            consecutiveFailures: h.consecutiveFailures,
            lastLatencyMs: h.lastLatencyMs,
            environment,
            checkedAt: h.lastCheckedAt,
          })
        )
      );
    } catch {
      // Persistence error in health probe is logged but does not block diagnostic response
    }

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      environment,
      providers: [goldApiComHealth, goldHealth, metalsHealth].map((h) => ({
        providerName: h.providerName,
        isConfigured: h.isConfigured,
        isAvailable: h.isAvailable,
        healthState: h.healthState,
        lastCheckedAt: h.lastCheckedAt,
        lastSuccessfulSync: h.lastSuccessfulSync,
        consecutiveFailures: h.consecutiveFailures,
        lastLatencyMs: h.lastLatencyMs,
        status: h.healthState,
      })),
      fxProviders: [exchangeRateHealth, frankfurterHealth].map((h) => ({
        providerName: h.providerName,
        isConfigured: h.isConfigured,
        isAvailable: h.isAvailable,
        healthState: h.healthState,
        lastCheckedAt: h.lastCheckedAt,
        lastSuccessfulSync: h.lastSuccessfulSync,
        consecutiveFailures: h.consecutiveFailures,
        lastLatencyMs: h.lastLatencyMs,
        status: h.healthState,
      })),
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
