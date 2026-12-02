import { z } from 'zod';

const DEFAULT_BACKEND_ORIGIN = 'http://localhost:4000';

const serverEnvSchema = z.object({
  BACKEND_ORIGIN: z.string().url().default(DEFAULT_BACKEND_ORIGIN),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

// Read at request time so Cloudflare Workers runtime env vars are never frozen at build time.
export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    BACKEND_ORIGIN: process.env.BACKEND_ORIGIN,
  });
  if (!parsed.success) {
    throw new Error('Invalid BACKEND_ORIGIN configuration');
  }
  return parsed.data;
}
