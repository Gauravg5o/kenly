import { z } from 'zod';

const DEFAULT_API_URL = 'http://localhost:4000/api/v1';

const clientEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.string().url().default(DEFAULT_API_URL),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;

function loadClientEnv(): ClientEnv {
  const parsed = clientEnvSchema.safeParse({
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  });
  if (!parsed.success) {
    throw new Error('Invalid NEXT_PUBLIC_API_URL configuration');
  }
  return parsed.data;
}

export const clientEnv: ClientEnv = loadClientEnv();
