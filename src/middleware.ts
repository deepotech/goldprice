import { NextRequest, NextResponse } from 'next/server';
import {
  generateCspNonce,
  shouldEnableHsts,
  buildSecurityHeaders,
} from '@/lib/security/headers';

export function middleware(request: NextRequest) {
  const nonce = generateCspNonce();
  const isApiRoute = request.nextUrl.pathname.startsWith('/api/');
  const isDevelopment = process.env.NODE_ENV === 'development';
  const isProductionHttps = shouldEnableHsts({
    appEnv: process.env.APP_ENV,
    nodeEnv: process.env.NODE_ENV,
    forwardedProto: request.headers.get('x-forwarded-proto'),
    protocol: request.nextUrl.protocol,
  });

  const securityHeaders = buildSecurityHeaders({
    nonce,
    isDevelopment,
    isProductionHttps,
    isApiRoute,
  });

  // Forward x-nonce and Content-Security-Policy on request headers so Next.js SSR
  // automatically attaches the matching nonce to its hydration scripts.
  const requestHeaders = new Headers(request.headers);
  if (!isApiRoute) {
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('Content-Security-Policy', securityHeaders['Content-Security-Policy']);
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  for (const [key, value] of Object.entries(securityHeaders)) {
    response.headers.set(key, value);
  }

  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
