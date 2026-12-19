export const API_BASE_PATH = '/api/v1';
export const CSRF_COOKIE_NAME = 'kenly_csrf_token';
export const CSRF_HEADER_NAME = 'X-CSRF-Token';
export const PROXY_SECRET_HEADER_NAME = 'x-proxy-secret';
export const PROXY_SECRET_MIN_LENGTH = 32;

export const AUTH_ROUTES = {
  LOGIN: '/login',
  SIGNUP: '/signup',
  DASHBOARD: '/dashboard',
  DOCUMENTS: '/documents',
  CHAT: '/chat',
} as const;

export const API_ENDPOINTS = {
  CSRF: '/auth/csrf',
  SIGNUP: '/auth/signup',
  LOGIN: '/auth/login',
  REFRESH: '/auth/refresh',
  LOGOUT: '/auth/logout',
  ME: '/auth/me',
  DOCUMENTS: '/documents',
  CHAT: '/chat',
  CONVERSATIONS: '/conversations',
} as const;

export const HTTP_STATUS_UNAUTHORIZED = 401;
export const PASSWORD_MIN_LENGTH = 8;
export const DOCUMENT_POLL_INTERVAL_MS = 2500;
export const MAX_UPLOAD_MB = 5;
