import type { NextFunction, Request, Response } from 'express';
import { COOKIE_NAMES, CSRF_HEADER_NAME, ERROR_CODES } from '../config/constants.js';
import { env } from '../config/env.js';
import { ForbiddenError } from '../errors/AppError.js';
import { timingSafeTokenMatch } from '../security/tokenCrypto.js';

const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfProtectionMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_HTTP_METHODS.has(req.method)) {
    next();
    return;
  }

  const requestOrigin = req.get('origin');
  if (requestOrigin !== undefined && requestOrigin !== env.FRONTEND_ORIGIN) {
    next(new ForbiddenError('Request origin is not allowed', ERROR_CODES.CSRF_INVALID));
    return;
  }

  const cookieToken: unknown = req.cookies?.[COOKIE_NAMES.CSRF_TOKEN];
  const headerToken = req.get(CSRF_HEADER_NAME);

  if (
    typeof cookieToken !== 'string' ||
    cookieToken.length === 0 ||
    typeof headerToken !== 'string' ||
    headerToken.length === 0 ||
    !timingSafeTokenMatch(cookieToken, headerToken)
  ) {
    next(new ForbiddenError('Invalid or missing CSRF token', ERROR_CODES.CSRF_INVALID));
    return;
  }

  next();
}
