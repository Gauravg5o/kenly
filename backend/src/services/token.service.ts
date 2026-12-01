import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { TOKEN_TTL, USER_ROLES, type UserRole } from '../config/constants.js';
import { env } from '../config/env.js';
import { UnauthorizedError } from '../errors/AppError.js';
import type { AccessTokenPayload, RefreshTokenPayload } from '../types/auth.types.js';

function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

export function issueAccessToken(userId: string, workspaceId: string, role: UserRole): string {
  const payload: AccessTokenPayload = {
    sub: userId,
    workspaceId,
    role,
    type: 'access',
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: TOKEN_TTL.ACCESS_SECONDS,
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      decoded.type !== 'access' ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.workspaceId !== 'string' ||
      !isUserRole(decoded.role)
    ) {
      throw new UnauthorizedError('Invalid access token payload');
    }
    return {
      sub: decoded.sub,
      workspaceId: decoded.workspaceId,
      role: decoded.role,
      type: 'access',
    };
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    throw new UnauthorizedError('Access token is invalid or expired');
  }
}

export function issueRefreshToken(userId: string, workspaceId: string, familyId: string): string {
  const payload: RefreshTokenPayload = {
    sub: userId,
    workspaceId,
    familyId,
    jti: crypto.randomUUID(),
    type: 'refresh',
  };
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: TOKEN_TTL.REFRESH_SECONDS,
  });
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      decoded.type !== 'refresh' ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.workspaceId !== 'string' ||
      typeof decoded.familyId !== 'string' ||
      typeof decoded.jti !== 'string'
    ) {
      throw new UnauthorizedError('Invalid refresh token payload');
    }
    return {
      sub: decoded.sub,
      workspaceId: decoded.workspaceId,
      familyId: decoded.familyId,
      jti: decoded.jti,
      type: 'refresh',
    };
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    throw new UnauthorizedError('Refresh token is invalid or expired');
  }
}
