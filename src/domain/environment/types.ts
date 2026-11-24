/**
 * Data Environment Contracts & Strict Isolation (Task 3)
 * Guarantees zero cross-contamination between production, development, and simulated data.
 */

export type DataEnvironment = 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT' | 'SIMULATED';

export const ALLOWED_DATA_ENVIRONMENTS: readonly DataEnvironment[] = [
  'PRODUCTION',
  'STAGING',
  'DEVELOPMENT',
  'SIMULATED',
] as const;

export class EnvironmentIsolationError extends Error {
  constructor(message: string) {
    super(`ENVIRONMENT_ISOLATION_ERROR: ${message}`);
    this.name = 'EnvironmentIsolationError';
  }
}

export class SimulationBlockedInProductionError extends EnvironmentIsolationError {
  constructor(message = 'Simulation mode is not permitted in production environment') {
    super(message);
    this.name = 'SimulationBlockedInProductionError';
  }
}
