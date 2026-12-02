import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TRUST_PROXY_HOPS } from '../../src/config/constants.js';
import { errorMiddleware } from '../../src/middleware/error.middleware.js';
import { createGlobalRateLimiter } from '../../src/middleware/security.middleware.js';

describe('Rate limiting behind proxy hops', () => {
  it('keys rate limits on the real client IP rather than the proxy IP', async () => {
    const app = express();
    app.set('trust proxy', TRUST_PROXY_HOPS);
    app.use(createGlobalRateLimiter({ enforceInTest: true, maxRequests: 2 }));
    app.get('/probe', (req, res) => {
      res.status(200).json({ clientIp: req.ip });
    });
    app.use(errorMiddleware);

    const cloudflareWorkerIp = '172.64.0.1';
    const firstClientIp = '203.0.113.10';
    const secondClientIp = '198.51.100.25';

    const firstAttempt = await request(app)
      .get('/probe')
      .set('X-Forwarded-For', `${firstClientIp}, ${cloudflareWorkerIp}`);
    expect(firstAttempt.status).toBe(200);
    expect(firstAttempt.body.clientIp).toBe(firstClientIp);

    const secondAttempt = await request(app)
      .get('/probe')
      .set('X-Forwarded-For', `${firstClientIp}, ${cloudflareWorkerIp}`);
    expect(secondAttempt.status).toBe(200);

    const throttledAttempt = await request(app)
      .get('/probe')
      .set('X-Forwarded-For', `${firstClientIp}, ${cloudflareWorkerIp}`);
    expect(throttledAttempt.status).toBe(429);
    expect(throttledAttempt.body.error.code).toBe('TOO_MANY_REQUESTS');

    const otherClientAttempt = await request(app)
      .get('/probe')
      .set('X-Forwarded-For', `${secondClientIp}, ${cloudflareWorkerIp}`);
    expect(otherClientAttempt.status).toBe(200);
    expect(otherClientAttempt.body.clientIp).toBe(secondClientIp);
  });
});
