import {
  API_ENDPOINTS,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  HTTP_STATUS_UNAUTHORIZED,
} from './constants';
import { clientEnv } from './env';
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
  const response = await fetch(`${clientEnv.NEXT_PUBLIC_API_URL}${API_ENDPOINTS.CSRF}`, {
    method: 'GET',
    credentials: 'include',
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

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!SAFE_METHODS.has(method)) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set(CSRF_HEADER_NAME, csrfToken);
    }
  }

  return fetch(`${clientEnv.NEXT_PUBLIC_API_URL}${path}`, {
    ...init,
    method,
    headers,
    credentials: 'include',
  });
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as ApiSuccessEnvelope<T> | ApiErrorEnvelope;
  if (!response.ok || !payload.success) {
    const errorInfo = !payload.success
      ? payload.error
      : { code: 'REQUEST_FAILED', message: 'Request failed' };
    throw new ApiRequestError(errorInfo.message, response.status, errorInfo.code);
  }
  return payload.data;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  allowRefresh = true,
): Promise<T> {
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

  return parseJsonResponse<T>(response);
}
