import { API_BASE_PATH } from '@/lib/constants';
import { getServerEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'content-type',
  'cookie',
  'origin',
  'user-agent',
  'x-csrf-token',
  'x-forwarded-for',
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

const METHODS_WITHOUT_BODY = new Set(['GET', 'HEAD', 'OPTIONS']);
const HTTP_BAD_REQUEST = 400;
const HTTP_BAD_GATEWAY = 502;

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

function hasUnsafePathSegment(segments: readonly string[]): boolean {
  return segments.some((segment) => segment === '.' || segment === '..' || segment.includes('\\'));
}

function buildUpstreamHeaders(request: Request): Headers {
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) {
      headers.set(name, value);
    }
  }
  return headers;
}

function buildDownstreamHeaders(upstreamHeaders: Headers): Headers {
  const headers = new Headers();
  upstreamHeaders.forEach((value, key) => {
    if (!STRIPPED_RESPONSE_HEADERS.has(key.toLowerCase())) {
      headers.append(key, value);
    }
  });

  // Preserve each Set-Cookie individually so multiple session cookies are never collapsed into one header.
  for (const cookie of upstreamHeaders.getSetCookie()) {
    headers.append('set-cookie', cookie);
  }
  return headers;
}

function buildJsonErrorResponse(status: number, code: string, message: string): Response {
  return new Response(
    JSON.stringify({
      success: false,
      error: { code, message },
    }),
    {
      status,
      headers: { 'content-type': 'application/json' },
    },
  );
}

async function proxyApiRequest(request: Request, context: RouteContext): Promise<Response> {
  const { path } = await context.params;
  if (path.length === 0 || hasUnsafePathSegment(path)) {
    return buildJsonErrorResponse(HTTP_BAD_REQUEST, 'BAD_REQUEST', 'Invalid API proxy path');
  }

  const { BACKEND_ORIGIN } = getServerEnv();
  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(
    `${API_BASE_PATH}/${path.join('/')}${incomingUrl.search}`,
    BACKEND_ORIGIN,
  );

  const init: RequestInit = {
    method: request.method,
    headers: buildUpstreamHeaders(request),
    redirect: 'manual',
  };
  if (!METHODS_WITHOUT_BODY.has(request.method) && request.body !== null) {
    init.body = await request.arrayBuffer();
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(targetUrl, init);
  } catch {
    return buildJsonErrorResponse(
      HTTP_BAD_GATEWAY,
      'UPSTREAM_UNAVAILABLE',
      'Unable to reach backend service',
    );
  }

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: buildDownstreamHeaders(upstreamResponse.headers),
  });
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  return proxyApiRequest(request, context);
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  return proxyApiRequest(request, context);
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  return proxyApiRequest(request, context);
}

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
  return proxyApiRequest(request, context);
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  return proxyApiRequest(request, context);
}

export async function OPTIONS(request: Request, context: RouteContext): Promise<Response> {
  return proxyApiRequest(request, context);
}
