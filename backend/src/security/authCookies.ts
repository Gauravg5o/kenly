import type { CookieOptions, Response } from 'express';
import {
  API_V1_PREFIX,
  COOKIE_NAMES,
  CSRF_TOKEN_BYTE_LENGTH,
  TOKEN_TTL,
} from '../config/constants.js';
import { env } from '../config/env.js';
import { generateOpaqueToken } from './tokenCrypto.js';

const AUTH_REFRESH_COOKIE_PATH = `${API_V1_PREFIX}/auth`;

function buildBaseCookieOptions(): CookieOptions {
  return {
    // Only mark Secure when the public frontend origin uses HTTPS so local HTTP production builds still accept cookies.
    secure: env.NODE_ENV === 'production' && env.FRONTEND_ORIGIN.startsWith('https://'),
    sameSite: 'lax',
  };
}

export function setAuthSessionCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
): string {
  const baseOptions = buildBaseCookieOptions();
  const csrfToken = generateOpaqueToken(CSRF_TOKEN_BYTE_LENGTH);

  res.cookie(COOKIE_NAMES.ACCESS_TOKEN, accessToken, {
    ...baseOptions,
    httpOnly: true,
    path: '/',
    maxAge: TOKEN_TTL.ACCESS_MS,
  });

  res.cookie(COOKIE_NAMES.REFRESH_TOKEN, refreshToken, {
    ...baseOptions,
    httpOnly: true,
    path: AUTH_REFRESH_COOKIE_PATH,
    maxAge: TOKEN_TTL.REFRESH_MS,
  });

  res.cookie(COOKIE_NAMES.CSRF_TOKEN, csrfToken, {
    ...baseOptions,
    httpOnly: false,
    path: '/',
    maxAge: TOKEN_TTL.REFRESH_MS,
  });

  return csrfToken;
}

export function setCsrfCookie(res: Response): string {
  const csrfToken = generateOpaqueToken(CSRF_TOKEN_BYTE_LENGTH);
  res.cookie(COOKIE_NAMES.CSRF_TOKEN, csrfToken, {
    ...buildBaseCookieOptions(),
    httpOnly: false,
    path: '/',
    maxAge: TOKEN_TTL.REFRESH_MS,
  });
  return csrfToken;
}

export function clearAuthSessionCookies(res: Response): void {
  const baseOptions = buildBaseCookieOptions();

  res.clearCookie(COOKIE_NAMES.ACCESS_TOKEN, {
    ...baseOptions,
    httpOnly: true,
    path: '/',
  });

  res.clearCookie(COOKIE_NAMES.REFRESH_TOKEN, {
    ...baseOptions,
    httpOnly: true,
    path: AUTH_REFRESH_COOKIE_PATH,
  });

  res.clearCookie(COOKIE_NAMES.CSRF_TOKEN, {
    ...baseOptions,
    httpOnly: false,
    path: '/',
  });
}
