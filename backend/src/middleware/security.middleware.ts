import cors from 'cors';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { API_V1_PREFIX, HEALTH_ROUTE_PATH, RATE_LIMIT } from '../config/constants.js';
import { env } from '../config/env.js';
import { TooManyRequestsError } from '../errors/AppError.js';
import { sanitizeInputValue } from '../security/inputSanitizer.js';

export function createHelmetMiddleware(): RequestHandler {
  return helmet();
}

export function createCorsMiddleware(): RequestHandler {
  return cors({
    origin: env.FRONTEND_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  });
}

interface RateLimiterOptions {
  maxRequests?: number;
  enforceInTest?: boolean;
}

export function createGlobalRateLimiter(options: RateLimiterOptions = {}): RequestHandler {
  return rateLimit({
    windowMs: RATE_LIMIT.GLOBAL_WINDOW_MS,
    limit: options.maxRequests ?? RATE_LIMIT.GLOBAL_MAX_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) =>
      (!options.enforceInTest && env.NODE_ENV === 'test') ||
      req.path === `${API_V1_PREFIX}${HEALTH_ROUTE_PATH}`,
    handler: (_req, _res, next) => {
      next(new TooManyRequestsError());
    },
  });
}

export function createAuthRateLimiter(options: RateLimiterOptions = {}): RequestHandler {
  return rateLimit({
    windowMs: RATE_LIMIT.AUTH_WINDOW_MS,
    limit: options.maxRequests ?? RATE_LIMIT.AUTH_MAX_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) =>
      (!options.enforceInTest && env.NODE_ENV === 'test') ||
      req.path === `${API_V1_PREFIX}${HEALTH_ROUTE_PATH}`,
    handler: (_req, _res, next) => {
      next(new TooManyRequestsError('Too many authentication attempts, please try again later'));
    },
  });
}

export function sanitizeRequestMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (req.body !== undefined) {
    req.body = sanitizeInputValue(req.body);
  }
  req.query = sanitizeInputValue(req.query) as Request['query'];
  req.params = sanitizeInputValue(req.params) as Request['params'];
  next();
}
