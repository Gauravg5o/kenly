import type { Request, Response } from 'express';
import { COOKIE_NAMES, HTTP_STATUS } from '../config/constants.js';
import { UnauthorizedError } from '../errors/AppError.js';
import { sendSuccess } from '../http/apiResponse.js';
import type { LoginInput, SignupInput } from '../schemas/auth.schema.js';
import {
  clearAuthSessionCookies,
  setAuthSessionCookies,
  setCsrfCookie,
} from '../security/authCookies.js';
import {
  getAuthenticatedSession,
  loginUser,
  logoutSession,
  rotateRefreshSession,
  signupWorkspaceOwner,
} from '../services/auth.service.js';

export async function getCsrfTokenController(_req: Request, res: Response): Promise<void> {
  const csrfToken = setCsrfCookie(res);
  sendSuccess(res, HTTP_STATUS.OK, { csrfToken });
}

export async function signupController(req: Request, res: Response): Promise<void> {
  const input = req.body as SignupInput;
  const session = await signupWorkspaceOwner(input);
  setAuthSessionCookies(res, session.accessToken, session.refreshToken);
  sendSuccess(res, HTTP_STATUS.CREATED, {
    user: session.user,
    workspace: session.workspace,
  });
}

export async function loginController(req: Request, res: Response): Promise<void> {
  const input = req.body as LoginInput;
  const session = await loginUser(input);
  setAuthSessionCookies(res, session.accessToken, session.refreshToken);
  sendSuccess(res, HTTP_STATUS.OK, {
    user: session.user,
    workspace: session.workspace,
  });
}

export async function refreshController(req: Request, res: Response): Promise<void> {
  const rawRefreshToken: unknown = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
  if (typeof rawRefreshToken !== 'string' || rawRefreshToken.length === 0) {
    clearAuthSessionCookies(res);
    throw new UnauthorizedError('Refresh token is missing');
  }

  try {
    const session = await rotateRefreshSession(rawRefreshToken);
    setAuthSessionCookies(res, session.accessToken, session.refreshToken);
    sendSuccess(res, HTTP_STATUS.OK, {
      user: session.user,
      workspace: session.workspace,
    });
  } catch (err) {
    clearAuthSessionCookies(res);
    throw err;
  }
}

export async function logoutController(req: Request, res: Response): Promise<void> {
  const rawRefreshToken: unknown = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
  const tokenString = typeof rawRefreshToken === 'string' ? rawRefreshToken : undefined;
  await logoutSession(tokenString);
  clearAuthSessionCookies(res);
  sendSuccess(res, HTTP_STATUS.OK, { loggedOut: true });
}

export async function meController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const session = await getAuthenticatedSession(req.auth);
  sendSuccess(res, HTTP_STATUS.OK, session);
}
