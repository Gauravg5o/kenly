import { z } from 'zod';
import { PROXY_SECRET_MIN_LENGTH } from './constants';

const DEFAULT_BACKEND_ORIGIN = 'http://localhost:4000';

const serverEnvSchema = z.object({
  BACKEND_ORIGIN: z.string().url().default(DEFAULT_BACKEND_ORIGIN),
  PROXY_SHARED_SECRET: z
    .string()
    .min(
      PROXY_SECRET_MIN_LENGTH,
      `PROXY_SHARED_SECRET must be at least ${PROXY_SECRET_MIN_LENGTH} chars`,
    ),
});

type ServerEnv = z.infer<typeof serverEnvSchema>;

// Read at request time so Cloudflare Workers runtime env vars are never frozen at build time.
export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    BACKEND_ORIGIN: process.env.BACKEND_ORIGIN,
    PROXY_SHARED_SECRET: process.env.PROXY_SHARED_SECRET,
  });
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid server environment configuration: ${formatted}`);
  }
  return parsed.data;
}
