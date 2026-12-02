import { z } from 'zod';
import { JWT_SECRET_MIN_LENGTH, PROXY_SECRET_MIN_LENGTH } from './constants.js';

const DEFAULT_PORT = 4000;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(DEFAULT_PORT),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(
      JWT_SECRET_MIN_LENGTH,
      `JWT_ACCESS_SECRET must be at least ${JWT_SECRET_MIN_LENGTH} chars`,
    ),
  JWT_REFRESH_SECRET: z
    .string()
    .min(
      JWT_SECRET_MIN_LENGTH,
      `JWT_REFRESH_SECRET must be at least ${JWT_SECRET_MIN_LENGTH} chars`,
    ),
  FRONTEND_ORIGIN: z.string().url('FRONTEND_ORIGIN must be a valid URL'),
  PROXY_SHARED_SECRET: z
    .string()
    .min(
      PROXY_SECRET_MIN_LENGTH,
      `PROXY_SHARED_SECRET must be at least ${PROXY_SECRET_MIN_LENGTH} chars`,
    ),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

type EnvConfig = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: NodeJS.ProcessEnv): EnvConfig {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}

export const env: EnvConfig = parseEnv(process.env);
