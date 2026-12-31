export const API_V1_PREFIX = '/api/v1';
export const HEALTH_ROUTE_PATH = '/health';
export const DOCUMENTS_ROUTE_PATH = '/documents';

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
} as const;

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  CSRF_INVALID: 'CSRF_INVALID',
  PROXY_SECRET_INVALID: 'PROXY_SECRET_INVALID',
  TOKEN_REUSE_DETECTED: 'TOKEN_REUSE_DETECTED',
  DOCUMENT_LIMIT_REACHED: 'DOCUMENT_LIMIT_REACHED',
  EMBEDDING_FAILED: 'EMBEDDING_FAILED',
  CHAT_PROVIDER_FAILED: 'CHAT_PROVIDER_FAILED',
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
  DOCUMENT_POLLING_WINDOW_MS: 15 * 60 * 1000,
  DOCUMENT_POLLING_MAX_REQUESTS: 1200,
  AUTH_WINDOW_MS: 15 * 60 * 1000,
  AUTH_MAX_REQUESTS: 20,
  CHAT_WINDOW_MS: 15 * 60 * 1000,
  CHAT_MAX_REQUESTS: 30,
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

export const DOCUMENT_STATUSES = ['pending', 'processing', 'ready', 'failed'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const DOCUMENT_MIME_TYPES = ['application/pdf', 'text/plain'] as const;
export type DocumentMimeType = (typeof DOCUMENT_MIME_TYPES)[number];

export const EMBEDDING_PROVIDERS = ['gemini'] as const;
export type EmbeddingProviderName = (typeof EMBEDDING_PROVIDERS)[number];

export const EMBEDDING_DEFAULTS = {
  PROVIDER: 'gemini',
  MODEL: 'gemini-embedding-001',
  DIMENSIONS: 768,
  MIN_DIMENSIONS: 128,
  MAX_DIMENSIONS: 3072,
  NATIVE_FULL_DIMENSIONS: 3072,
  BATCH_SIZE: 10,
  BATCH_DELAY_MS: 250,
  TIMEOUT_MS: 15_000,
  MAX_RETRIES: 3,
  INITIAL_BACKOFF_MS: 1000,
  API_BASE_URL: 'https://generativelanguage.googleapis.com/v1beta',
  API_KEY_HEADER: 'x-goog-api-key',
} as const;

export const INGESTION = {
  UPLOAD_FIELD_NAME: 'file',
  MAX_UPLOAD_BYTES: 5 * 1024 * 1024,
  MAX_PDF_PAGES: 100,
  EXTRACTION_TIMEOUT_MS: 15_000,
  DEFAULT_MAX_DOCS_PER_WORKSPACE: 20,
  MAX_DOCS_CONFIG_CEILING: 1000,
  CHUNK_TARGET_TOKENS: 500,
  CHUNK_OVERLAP_TOKENS: 50,
  FILENAME_MAX_LENGTH: 120,
  RESTART_INTERRUPTED_MESSAGE:
    'Ingestion interrupted by server restart. Retry to process this document.',
} as const;

export const RETRIEVAL = {
  VECTOR_INDEX_NAME: 'chunks_vector_index',
  VECTOR_PATH: 'embedding',
  DEFAULT_TOP_K: 5,
  MAX_TOP_K: 20,
  NUM_CANDIDATES_MULTIPLIER: 10,
  MAX_QUERY_LENGTH: 2000,
} as const;

export const MESSAGE_ROLES = ['user', 'assistant'] as const;
export type MessageRole = (typeof MESSAGE_ROLES)[number];

export const CHAT_PROVIDERS = ['gemini'] as const;
export type ChatProviderName = (typeof CHAT_PROVIDERS)[number];

export const CHAT_DEFAULTS = {
  PROVIDER: 'gemini',
  MODEL: 'gemini-2.5-flash',
  TIMEOUT_MS: 30_000,
  MAX_RETRIES: 2,
  INITIAL_BACKOFF_MS: 1000,
  MAX_MESSAGE_LENGTH: 2000,
  MAX_HISTORY_MESSAGES: 10,
  MAX_CONVERSATION_TITLE_LENGTH: 80,
  INSUFFICIENT_CONTEXT_MESSAGE:
    'I could not find enough information in your workspace documents to answer that question.',
} as const;
