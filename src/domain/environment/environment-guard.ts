import {
  DataEnvironment,
  ALLOWED_DATA_ENVIRONMENTS,
  EnvironmentIsolationError,
} from './types';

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
 * Derives current application data environment from process environment or explicit flags.
 * Fails closed if the environment cannot be deterministically resolved.
 */
export function resolveCurrentEnvironment(isSimulated?: boolean): DataEnvironment {
  if (isSimulated) {
    return 'SIMULATED';
  }

  const appEnv = process.env.APP_ENV || process.env.NODE_ENV;
  if (!appEnv) {
    // In local development without APP_ENV set, fallback to DEVELOPMENT (never silently PRODUCTION)
    return 'DEVELOPMENT';
  }

  const upper = appEnv.toUpperCase();
  if (upper === 'PRODUCTION' || upper === 'PROD') {
    return 'PRODUCTION';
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
}
