import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { pinoHttp } from 'pino-http';
import { API_V1_PREFIX, JSON_BODY_LIMIT, TRUST_PROXY_HOPS } from './config/constants.js';
import { logger } from './config/logger.js';
import { csrfProtectionMiddleware } from './middleware/csrf.middleware.js';
import { errorMiddleware, notFoundMiddleware } from './middleware/error.middleware.js';
import { proxySecretMiddleware } from './middleware/proxySecret.middleware.js';
import {
  createCorsMiddleware,
  createGlobalRateLimiter,
  createHelmetMiddleware,
  sanitizeRequestMiddleware,
} from './middleware/security.middleware.js';
import { createV1Router } from './routes/v1/index.js';

export function createApp(): Express {
  const app = express();

  // Two hops: Render edge proxy + Cloudflare same-origin API proxy.
  app.set('trust proxy', TRUST_PROXY_HOPS);
  app.use(createHelmetMiddleware());
  app.use(createCorsMiddleware());
  app.use(createGlobalRateLimiter());
  app.use(pinoHttp({ logger }));
  app.use(API_V1_PREFIX, proxySecretMiddleware);
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(cookieParser());
  app.use(sanitizeRequestMiddleware);
  app.use(csrfProtectionMiddleware);

  app.use(API_V1_PREFIX, createV1Router());

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
