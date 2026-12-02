import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env.js';

describe('Environment validation', () => {
  it('parses a complete and valid environment configuration', () => {
    const parsed = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      MONGODB_URI: 'mongodb+srv://cluster.example.net/kenly',
      JWT_ACCESS_SECRET: 'a-very-secure-access-secret-with-32-chars',
      JWT_REFRESH_SECRET: 'a-very-secure-refresh-secret-with-32-chars',
      FRONTEND_ORIGIN: 'https://app.kenly.io',
      PROXY_SHARED_SECRET: 'a-very-secure-proxy-secret-with-32-chars',
      LOG_LEVEL: 'warn',
    });

    expect(parsed.PORT).toBe(8080);
    expect(parsed.NODE_ENV).toBe('production');
    expect(parsed.FRONTEND_ORIGIN).toBe('https://app.kenly.io');
    expect(parsed.PROXY_SHARED_SECRET).toBe('a-very-secure-proxy-secret-with-32-chars');
  });

  it('rejects missing or weak JWT or proxy secrets at startup', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        MONGODB_URI: 'mongodb://localhost:27017/kenly',
        JWT_ACCESS_SECRET: 'too-short',
        JWT_REFRESH_SECRET: 'also-short',
        FRONTEND_ORIGIN: 'http://localhost:3000',
        PROXY_SHARED_SECRET: 'short',
      }),
    ).toThrow(/Invalid environment configuration/);
  });
});
