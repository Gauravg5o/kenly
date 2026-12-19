export const API_V1_PREFIX = '/api/v1';
export const HEALTH_ROUTE_PATH = '/health';

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  CSRF_INVALID: 'CSRF_INVALID',
  PROXY_SECRET_INVALID: 'PROXY_SECRET_INVALID',
  TOKEN_REUSE_DETECTED: 'TOKEN_REUSE_DETECTED',
} as const;

export const COOKIE_NAMES = {
  ACCESS_TOKEN: 'kenly_access_token',
  REFRESH_TOKEN: 'kenly_refresh_token',
  CSRF_TOKEN: 'kenly_csrf_token',
} as const;

export const CSRF_HEADER_NAME = 'x-csrf-token';
export const CSRF_TOKEN_BYTE_LENGTH = 32;
export const PROXY_SECRET_HEADER_NAME = 'x-proxy-secret';
export const PROXY_SECRET_MIN_LENGTH = 32;

export const TOKEN_TTL = {
  ACCESS_MINUTES: 15,
  ACCESS_SECONDS: 15 * 60,
  ACCESS_MS: 15 * 60 * 1000,
  REFRESH_DAYS: 7,
  REFRESH_SECONDS: 7 * 24 * 60 * 60,
  REFRESH_MS: 7 * 24 * 60 * 60 * 1000,
} as const;

export const PASSWORD_HASH_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 80;
export const JWT_SECRET_MIN_LENGTH = 32;

export const RATE_LIMIT = {
  GLOBAL_WINDOW_MS: 15 * 60 * 1000,
  GLOBAL_MAX_REQUESTS: 200,
  AUTH_WINDOW_MS: 15 * 60 * 1000,
  AUTH_MAX_REQUESTS: 20,
} as const;

export const JSON_BODY_LIMIT = '100kb';
export const TRUST_PROXY_HOPS = 2;
export const MONGO_DUPLICATE_KEY_CODE = 11000;
export const MONGO_PING_COMMAND = { ping: 1 } as const;
export const MONGO_CONNECT_OPTIONS = {
  serverSelectionTimeoutMS: 10_000,
  socketTimeoutMS: 45_000,
  maxPoolSize: 10,
} as const;
export const SERVER_TIMEOUTS = {
  KEEP_ALIVE_MS: 65_000,
  HEADERS_MS: 66_000,
  SHUTDOWN_FORCE_EXIT_MS: 10_000,
} as const;

export const WORKSPACE_PLANS = ['free', 'pro'] as const;
export type WorkspacePlan = (typeof WORKSPACE_PLANS)[number];

export const USER_ROLES = ['owner', 'member'] as const;
export type UserRole = (typeof USER_ROLES)[number];
