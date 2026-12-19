import { buildDownstreamHeaders, buildUpstreamHeaders } from '@/lib/apiProxy';
import { API_BASE_PATH } from '@/lib/constants';
import { getServerEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

const METHODS_WITHOUT_BODY = new Set(['GET', 'HEAD', 'OPTIONS']);
const HTTP_BAD_REQUEST = 400;
const HTTP_BAD_GATEWAY = 502;

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

function hasUnsafePathSegment(segments: readonly string[]): boolean {
  return segments.some((segment) => segment === '.' || segment === '..' || segment.includes('\\'));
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

  const { BACKEND_ORIGIN, PROXY_SHARED_SECRET } = getServerEnv();
  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(
    `${API_BASE_PATH}/${path.join('/')}${incomingUrl.search}`,
    BACKEND_ORIGIN,
  );

  const init: RequestInit & { duplex?: 'half' } = {
    method: request.method,
    headers: buildUpstreamHeaders(request.headers, PROXY_SHARED_SECRET),
    redirect: 'manual',
  };
  if (!METHODS_WITHOUT_BODY.has(request.method) && request.body !== null) {
    init.body = request.body;
    init.duplex = 'half';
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
