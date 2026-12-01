import type { NextFunction, Request, Response } from 'express';
import { COOKIE_NAMES } from '../config/constants.js';
import { UnauthorizedError } from '../errors/AppError.js';
import { verifyAccessToken } from '../services/token.service.js';

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const accessToken: unknown = req.cookies?.[COOKIE_NAMES.ACCESS_TOKEN];
  if (typeof accessToken !== 'string' || accessToken.length === 0) {
    next(new UnauthorizedError('Authentication token is missing'));
    return;
  }

  const payload = verifyAccessToken(accessToken);
  req.auth = {
    userId: payload.sub,
    workspaceId: payload.workspaceId,
    role: payload.role,
  };
  next();
}
