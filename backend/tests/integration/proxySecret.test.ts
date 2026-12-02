import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { PROXY_SECRET_HEADER_NAME } from '../../src/config/constants.js';
import { env } from '../../src/config/env.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';

describe('Proxy shared secret middleware', () => {
  const app = createApp();

  beforeAll(async () => {
    await startMemoryMongo();
  });

  afterAll(async () => {
    await clearMemoryMongo();
    await stopMemoryMongo();
  });

  it('allows /api/v1/health without X-Proxy-Secret', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it('allows /api/v1/* requests when X-Proxy-Secret matches the configured secret', async () => {
    const response = await request(app)
      .get('/api/v1/auth/csrf')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it('rejects /api/v1/* requests missing X-Proxy-Secret with 403', async () => {
    const response = await request(app).get('/api/v1/auth/csrf');

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'PROXY_SECRET_INVALID',
        message: 'Invalid or missing proxy secret',
      },
    });
  });

  it('rejects /api/v1/* requests with an incorrect X-Proxy-Secret with 403', async () => {
    const sameLengthWrongSecret = 'x'.repeat(env.PROXY_SHARED_SECRET.length);
    const sameLengthResponse = await request(app)
      .get('/api/v1/auth/csrf')
      .set(PROXY_SECRET_HEADER_NAME, sameLengthWrongSecret);

    expect(sameLengthResponse.status).toBe(403);
    expect(sameLengthResponse.body.error.code).toBe('PROXY_SECRET_INVALID');

    const shortWrongResponse = await request(app)
      .get('/api/v1/auth/csrf')
      .set(PROXY_SECRET_HEADER_NAME, 'wrong-secret');

    expect(shortWrongResponse.status).toBe(403);
    expect(shortWrongResponse.body.error.code).toBe('PROXY_SECRET_INVALID');
  });
});
