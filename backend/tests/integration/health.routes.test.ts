import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';

describe('Health and error envelope routes', () => {
  const app = createApp();

  beforeAll(async () => {
    await startMemoryMongo();
  });

  afterAll(async () => {
    await clearMemoryMongo();
    await stopMemoryMongo();
  });

  it('returns service and database connectivity status from /api/v1/health', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        status: 'ok',
        database: 'connected',
      },
    });
  });

  it('returns standardized 404 error envelope for unknown routes', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/v1/does-not-exist not found',
      },
    });
  });
});
