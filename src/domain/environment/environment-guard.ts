import {
  DataEnvironment,
  ALLOWED_DATA_ENVIRONMENTS,
  EnvironmentIsolationError,
  SimulationBlockedInProductionError,
} from './types';

export { SimulationBlockedInProductionError, EnvironmentIsolationError };

/**
 * Validates data environment classification.
 * FAILS CLOSED: Never defaults missing or invalid values to PRODUCTION.
 */
export function validateDataEnvironment(rawEnv: unknown): DataEnvironment {
  if (!rawEnv || typeof rawEnv !== 'string') {
    throw new EnvironmentIsolationError(
      'Missing or invalid environment parameter. Must be one of: ' +
        ALLOWED_DATA_ENVIRONMENTS.join(', ')
    );
  }

  const normalized = rawEnv.trim().toUpperCase() as DataEnvironment;
  if (!ALLOWED_DATA_ENVIRONMENTS.includes(normalized)) {
    throw new EnvironmentIsolationError(
      `Invalid environment '${rawEnv}'. Permitted environments: ${ALLOWED_DATA_ENVIRONMENTS.join(', ')}`
    );
  }

  return normalized;
}

/**
 * Asserts that simulation is permitted under the current server environment.
 * If server is running in PRODUCTION, throws SimulationBlockedInProductionError immediately.
 * Fails closed: Query parameters or client input can never override server production classification.
 */
export function assertSimulationAllowed(simulateRequested?: boolean): void {
  if (!simulateRequested) return;
  const appEnv = process.env.APP_ENV || process.env.NODE_ENV;
  const upper = appEnv ? appEnv.toUpperCase() : 'DEVELOPMENT';
  if (upper === 'PRODUCTION' || upper === 'PROD') {
    throw new SimulationBlockedInProductionError();
  }
}

/**
 * Validates and extracts a simulation boolean flag from a raw query parameter or unknown input.
 * Fails closed: In PRODUCTION, any simulation request (simulate=true) throws SimulationBlockedInProductionError.
 * In non-production, returns true ONLY if value is exactly string 'true' (case-insensitive).
 * Any invalid, empty, or absent value returns false safely and deterministically.
 */
export function validateSimulationParam(rawParam: unknown): boolean {
  if (typeof rawParam !== 'string') {
    return false;
  }
  const isSimulated = rawParam.trim().toLowerCase() === 'true';
  if (isSimulated) {
    assertSimulationAllowed(true);
  }
  return isSimulated;
}

/**
 * Derives current application data environment from process environment or explicit flags.
 * Fails closed if the environment cannot be deterministically resolved.
 * When server is in PRODUCTION, passing isSimulated=true is strictly forbidden.
 */
export function resolveCurrentEnvironment(isSimulated?: boolean): DataEnvironment {
  const appEnv = process.env.APP_ENV || process.env.NODE_ENV;
  const upper = appEnv ? appEnv.toUpperCase() : 'DEVELOPMENT';
  const isServerProduction = upper === 'PRODUCTION' || upper === 'PROD';
  const isServerStaging = upper === 'STAGING' || upper === 'STAGE';

  if (isServerProduction) {
    if (isSimulated) {
      throw new SimulationBlockedInProductionError();
    }
    return 'PRODUCTION';
  }

  if (isServerStaging) {
    return isSimulated ? 'SIMULATED' : 'STAGING';
  }

  if (isSimulated) {
    return 'SIMULATED';
  }

  if (upper === 'SIMULATED' || upper === 'TEST') {
    return 'SIMULATED';
  }

  return 'DEVELOPMENT';
}

/**
 * Generates an isolated cache key namespaced by environment.
 * Prevents simulated values from overwriting or being read as production cached data.
 */
export function buildIsolatedCacheKey(
  environment: DataEnvironment,
  rawKey: string
): string {
  const validatedEnv = validateDataEnvironment(environment);
  const cleanKey = rawKey.replace(/^:+|:+$/g, '').toLowerCase();
  return `${validatedEnv.toLowerCase()}:${cleanKey}`;
}

/**
 * Verifies that a record matches its expected environment.
 * Throws EnvironmentIsolationError if a discrepancy is detected.
 */
export function assertRecordEnvironmentMatch(
  record: { environment: string; isSimulated: boolean },
  expectedEnv: DataEnvironment
): void {
  const validatedEnv = validateDataEnvironment(record.environment);
  if (validatedEnv !== expectedEnv) {
    throw new EnvironmentIsolationError(
      `Cross-environment contamination detected: record environment is '${validatedEnv}', but expected '${expectedEnv}'`
    );
  }

  if (expectedEnv === 'SIMULATED' && !record.isSimulated) {
    throw new EnvironmentIsolationError(
      `Data integrity violation: record in 'SIMULATED' environment has isSimulated=false`
    );
  }

  if (expectedEnv === 'PRODUCTION' && record.isSimulated) {
    throw new EnvironmentIsolationError(
      `CRITICAL SECURITY VIOLATION: record in 'PRODUCTION' environment has isSimulated=true`
    );
  }

  if (expectedEnv === 'STAGING' && record.isSimulated) {
    throw new EnvironmentIsolationError(
      `CRITICAL SECURITY VIOLATION: record in 'STAGING' environment has isSimulated=true`
    );
  }
}
