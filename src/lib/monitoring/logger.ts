/**
 * Minimal Structured Monitoring & Observability Foundation (Phase 6.2 / Remediated 6.2.2)
 *
 * - Emits low-cardinality structured JSON logs
 * - Recursively sanitizes nested objects, arrays, and Error instances without circular crashes
 * - Redacts all configured provider API keys, CRON_SECRET, CLOUDFLARE_ORIGIN_SECRET,
 *   DB/Redis connection URLs, Bearer tokens, and x-api-key headers
 */

import { redactProviderSecret } from '@/providers/gold-api-com.provider';
import { resolveCurrentEnvironment } from '@/domain/environment/environment-guard';

export type MonitoringEventName =
  | 'gold_provider_success'
  | 'gold_provider_failure'
  | 'fx_provider_success'
  | 'fx_provider_failure'
  | 'ingestion_job_success'
  | 'ingestion_job_failure'
  | 'redis_unavailable'
  | 'postgresql_unavailable'
  | 'stale_gold_data'
  | 'stale_fx_data'
  | 'rate_limit_rejected'
  | 'internal_auth_failure';

export type MonitoringLevel = 'info' | 'warn' | 'error';

export interface MonitoringEvent {
  event: MonitoringEventName;
  level: MonitoringLevel;
  timestamp: string;
  environment: string;
  route?: string;
  provider?: string;
  currency?: string;
  status?: string;
  code?: string;
  latencyMs?: number;
  message?: string;
}

export interface IMonitoringSink {
  emit(event: MonitoringEvent): void;
}

const SENSITIVE_KEY_PATTERN =
  /secret|token|password|passphrase|api[-_]?key|apikey|authorization|auth[-_]?header|x[-_]?api[-_]?key|cookie|set-cookie|database[-_]?url|direct[-_]?url|redis[-_]?url|cron[-_]?secret|origin[-_]?verify/i;

const CONNECTION_STRING_PATTERN = /(postgres(?:ql)?|rediss?):\/\/[^\s"'`]+/gi;
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi;
const BASIC_AUTH_PATTERN = /Basic\s+[A-Za-z0-9+/=]+/gi;

const ENV_SECRET_NAMES = [
  'GOLD_API_COM_API_KEY',
  'GOLD_API_COM_KEY',
  'GOLDAPI_API_KEY',
  'GOLDAPI_KEY',
  'METALS_API_KEY',
  'EXCHANGERATE_API_KEY',
  'CRON_SECRET',
  'CLOUDFLARE_ORIGIN_SECRET',
  'UPSTASH_REDIS_REST_TOKEN',
] as const;

export function sanitizeLogString(input: string): string {
  let sanitized = redactProviderSecret(input);
  sanitized = sanitized.replace(CONNECTION_STRING_PATTERN, '$1://[REDACTED]');
  sanitized = sanitized.replace(BEARER_PATTERN, 'Bearer [REDACTED]');
  sanitized = sanitized.replace(BASIC_AUTH_PATTERN, 'Basic [REDACTED]');
  sanitized = sanitized.replace(/x-origin-verify\s*[:=]\s*[^\s,;]+/gi, 'x-origin-verify=[REDACTED]');

  for (const envName of ENV_SECRET_NAMES) {
    const val = process.env[envName]?.trim();
    if (val && val.length >= 4) {
      sanitized = redactProviderSecret(sanitized, val);
    }
  }

  return sanitized;
}

function sanitizeRecursive(value: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (depth > 8) {
    return '[TRUNCATED_DEPTH]';
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return sanitizeLogString(value);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeLogString(value.message),
    };
  }
  if (typeof value === 'object') {
    if (seen.has(value)) {
      return '[CIRCULAR]';
    }
    seen.add(value);

    if (Array.isArray(value)) {
      return value.map((item) => sanitizeRecursive(item, seen, depth + 1));
    }

    const cleanObj: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        cleanObj[key] = '[REDACTED]';
      } else {
        cleanObj[key] = sanitizeRecursive(val, seen, depth + 1);
      }
    }
    return cleanObj;
  }

  return String(value);
}

export function sanitizeMonitoringFields(
  fields: Record<string, unknown>
): Record<string, unknown> {
  return sanitizeRecursive(fields, new WeakSet<object>(), 0) as Record<string, unknown>;
}

class ConsoleJsonMonitoringSink implements IMonitoringSink {
  emit(event: MonitoringEvent): void {
    const line = JSON.stringify(event);
    if (event.level === 'error') {
      console.error(line);
    } else if (event.level === 'warn') {
      console.warn(line);
    } else if (process.env.NODE_ENV !== 'test') {
      console.info(line);
    }
  }
}

let activeSink: IMonitoringSink = new ConsoleJsonMonitoringSink();

export function setMonitoringSink(sink: IMonitoringSink): void {
  activeSink = sink;
}

export function resetMonitoringSink(): void {
  activeSink = new ConsoleJsonMonitoringSink();
}

export function recordMonitoringEvent(
  event: MonitoringEventName,
  level: MonitoringLevel,
  details?: Omit<Partial<MonitoringEvent>, 'event' | 'level' | 'timestamp' | 'environment'>
): MonitoringEvent {
  let environment = 'DEVELOPMENT';
  try {
    environment = resolveCurrentEnvironment();
  } catch {
    environment = 'UNKNOWN';
  }

  const payload: MonitoringEvent = {
    event,
    level,
    timestamp: new Date().toISOString(),
    environment,
    ...(details?.route ? { route: details.route } : {}),
    ...(details?.provider ? { provider: details.provider } : {}),
    ...(details?.currency ? { currency: details.currency } : {}),
    ...(details?.status ? { status: details.status } : {}),
    ...(details?.code ? { code: details.code } : {}),
    ...(typeof details?.latencyMs === 'number' ? { latencyMs: details.latencyMs } : {}),
    ...(details?.message ? { message: sanitizeLogString(details.message) } : {}),
  };

  activeSink.emit(payload);
  return payload;
}
