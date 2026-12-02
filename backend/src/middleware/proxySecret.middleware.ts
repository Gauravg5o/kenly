import type { NextFunction, Request, Response } from 'express';
import { ERROR_CODES, HEALTH_ROUTE_PATH, PROXY_SECRET_HEADER_NAME } from '../config/constants.js';
import { env } from '../config/env.js';
import { ForbiddenError } from '../errors/AppError.js';
import { timingSafeTokenMatch } from '../security/tokenCrypto.js';

function isHealthCheckPath(requestPath: string): boolean {
  return requestPath === HEALTH_ROUTE_PATH || requestPath === `${HEALTH_ROUTE_PATH}/`;
}

export function proxySecretMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (isHealthCheckPath(req.path)) {
    next();
    return;
  }

  const providedSecret = req.get(PROXY_SECRET_HEADER_NAME);
  if (
    typeof providedSecret !== 'string' ||
    providedSecret.length === 0 ||
    !timingSafeTokenMatch(providedSecret, env.PROXY_SHARED_SECRET)
  ) {
    next(new ForbiddenError('Invalid or missing proxy secret', ERROR_CODES.PROXY_SECRET_INVALID));
    return;
  }

  next();
}
