import {
  API_BASE_PATH,
  API_ENDPOINTS,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  HTTP_STATUS_UNAUTHORIZED,
} from './constants';
import type { ApiErrorEnvelope, ApiSuccessEnvelope } from '@/types/api';

export class ApiRequestError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function readCookieValue(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

async function ensureCsrfToken(): Promise<string | null> {
  const existing = readCookieValue(CSRF_COOKIE_NAME);
  if (existing) {
    return existing;
  }
  const response = await fetch(`${API_BASE_PATH}${API_ENDPOINTS.CSRF}`, {
    method: 'GET',
    credentials: 'same-origin',
  });
  if (!response.ok) {
    return null;
  }
  const json = (await response.json()) as ApiSuccessEnvelope<{ csrfToken: string }>;
  return json.data.csrfToken;
}

async function executeFetch(path: string, init: RequestInit): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);

  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!SAFE_METHODS.has(method)) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set(CSRF_HEADER_NAME, csrfToken);
    }
  }

  return fetch(`${API_BASE_PATH}${path}`, {
    ...init,
    method,
    headers,
    credentials: 'same-origin',
  });
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  let payload: ApiSuccessEnvelope<T> | ApiErrorEnvelope | null = null;
  try {
    payload = (await response.json()) as ApiSuccessEnvelope<T> | ApiErrorEnvelope;
  } catch {
    if (response.ok) {
      throw new ApiRequestError(
        'Invalid response format from server',
        response.status,
        'INVALID_RESPONSE',
      );
    }
  }

  if (!response.ok || !payload || !payload.success) {
    const errorInfo =
      payload && !payload.success
        ? payload.error
        : { code: 'REQUEST_FAILED', message: `Request failed with status ${response.status}` };
    throw new ApiRequestError(errorInfo.message, response.status, errorInfo.code);
  }
  return payload.data;
}

export async function apiStreamRequest(
  path: string,
  init: RequestInit = {},
  allowRefresh = true,
): Promise<Response> {
  let response = await executeFetch(path, init);

  if (
    response.status === HTTP_STATUS_UNAUTHORIZED &&
    allowRefresh &&
    path !== API_ENDPOINTS.REFRESH &&
    path !== API_ENDPOINTS.LOGIN &&
    path !== API_ENDPOINTS.SIGNUP
  ) {
    const refreshResponse = await executeFetch(API_ENDPOINTS.REFRESH, { method: 'POST' });
    if (refreshResponse.ok) {
      response = await executeFetch(path, init);
    }
  }

  if (!response.ok) {
    await parseJsonResponse<never>(response);
  }
  return response;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  allowRefresh = true,
): Promise<T> {
  const response = await apiStreamRequest(path, init, allowRefresh);
  return parseJsonResponse<T>(response);
}
