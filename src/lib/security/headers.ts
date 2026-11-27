/**
 * Security Headers Builder (Phase 6.2)
 *
 * - Generates strict nonce-based Content Security Policy (CSP) for HTML responses.
 * - Uses strict locked-down CSP for JSON API responses.
 * - Enables HSTS strictly in production HTTPS environments (without preload).
 * - Preserves existing security headers from next.config.mjs.
 */

export interface SecurityHeaderOptions {
  nonce: string;
  isDevelopment: boolean;
  isProductionHttps: boolean;
  isApiRoute: boolean;
}

export function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Evaluates whether HSTS should be emitted.
 * Enabled ONLY when running in production AND over HTTPS.
 * Preload is intentionally omitted unless explicitly approved separately.
 */
export function shouldEnableHsts(params: {
  appEnv?: string;
  nodeEnv?: string;
  forwardedProto?: string | null;
  protocol?: string;
}): boolean {
  const env = (params.appEnv || params.nodeEnv || '').trim().toLowerCase();
  if (env !== 'production' && env !== 'prod') {
    return false;
  }

  const proto = (params.forwardedProto || params.protocol || '').replace(':', '').trim().toLowerCase();
  return proto === 'https';
}

export function buildHtmlContentSecurityPolicy(params: {
  nonce: string;
  isDevelopment: boolean;
}): string {
  const scriptSrc = params.isDevelopment
    ? `script-src 'self' 'nonce-${params.nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `script-src 'self' 'nonce-${params.nonce}' 'strict-dynamic'`;

  const directives = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ];

  return directives.join('; ');
}

export function buildApiContentSecurityPolicy(): string {
  return "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";
}

export function buildSecurityHeaders(options: SecurityHeaderOptions): Record<string, string> {
  const headers: Record<string, string> = {
    'X-DNS-Prefetch-Control': 'on',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': options.isApiRoute
      ? buildApiContentSecurityPolicy()
      : buildHtmlContentSecurityPolicy({
          nonce: options.nonce,
          isDevelopment: options.isDevelopment,
        }),
  };

  if (options.isProductionHttps) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }

  return headers;
}
