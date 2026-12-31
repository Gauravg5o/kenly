import { PROXY_SECRET_HEADER_NAME } from './constants';

const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'content-type',
  'cookie',
  'origin',
  'user-agent',
  'x-csrf-token',
  'x-forwarded-host',
  'x-forwarded-proto',
] as const;

const STRIPPED_RESPONSE_HEADERS = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'set-cookie',
  'transfer-encoding',
]);

function resolveClientIpForForwarding(requestHeaders: Headers): string | null {
  const cfConnectingIp = requestHeaders.get('cf-connecting-ip')?.trim();
  if (cfConnectingIp) {
    return cfConnectingIp;
  }

  const realIp = requestHeaders.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  const forwardedFor = requestHeaders.get('x-forwarded-for')?.trim();
  if (!forwardedFor) {
    return null;
  }

  const firstIp = forwardedFor.split(',')[0]?.trim();
  return firstIp && firstIp.length > 0 ? firstIp : null;
}

export function buildUpstreamHeaders(requestHeaders: Headers, proxySecret: string): Headers {
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = requestHeaders.get(name);
    if (value !== null) {
      headers.set(name, value);
    }
  }

  // Prefer Cloudflare's authoritative client IP header so spoofed X-Forwarded-For values are discarded.
  const clientIp = resolveClientIpForForwarding(requestHeaders);
  if (clientIp !== null) {
    headers.set('x-forwarded-for', clientIp);
  }

  headers.set(PROXY_SECRET_HEADER_NAME, proxySecret);

  return headers;
}

export function buildDownstreamHeaders(upstreamHeaders: Headers): Headers {
  const headers = new Headers();
  upstreamHeaders.forEach((value, key) => {
    if (!STRIPPED_RESPONSE_HEADERS.has(key.toLowerCase())) {
      headers.append(key, value);
    }
  });

  const contentType = upstreamHeaders.get('content-type')?.toLowerCase() ?? '';
  if (contentType.includes('text/event-stream')) {
    headers.set('cache-control', 'no-cache, no-transform');
    headers.set('x-accel-buffering', 'no');
  }

  // Preserve each Set-Cookie individually so multiple session cookies are never collapsed into one header.
  for (const cookie of upstreamHeaders.getSetCookie()) {
    headers.append('set-cookie', cookie);
  }
  return headers;
}
