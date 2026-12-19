import request from 'supertest';
import type { createApp } from '../../src/app.js';
import {
  COOKIE_NAMES,
  CSRF_HEADER_NAME,
  PROXY_SECRET_HEADER_NAME,
} from '../../src/config/constants.js';
import { env } from '../../src/config/env.js';
import { buildCookieHeader, extractCookieValue } from './cookieJar.js';

export interface WorkspaceTestSession {
  workspaceId: string;
  userId: string;
  cookieHeader: string;
  csrfToken: string;
}

export async function createAuthenticatedWorkspace(
  app: ReturnType<typeof createApp>,
  params: { name: string; email: string; workspaceName: string },
): Promise<WorkspaceTestSession> {
  const csrfRes = await request(app)
    .get('/api/v1/auth/csrf')
    .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET);

  const initialCsrf = extractCookieValue(csrfRes.headers['set-cookie'], COOKIE_NAMES.CSRF_TOKEN);
  if (!initialCsrf) {
    throw new Error('Failed to fetch initial CSRF token');
  }

  const signupRes = await request(app)
    .post('/api/v1/auth/signup')
    .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
    .set('Cookie', buildCookieHeader({ [COOKIE_NAMES.CSRF_TOKEN]: initialCsrf }))
    .set(CSRF_HEADER_NAME, initialCsrf)
    .send({
      name: params.name,
      email: params.email,
      password: 'strong-password-123',
      workspaceName: params.workspaceName,
    });

  if (signupRes.status !== 201) {
    throw new Error(`Expected 201 signup, received ${signupRes.status}`);
  }

  const accessToken = extractCookieValue(
    signupRes.headers['set-cookie'],
    COOKIE_NAMES.ACCESS_TOKEN,
  );
  const csrfToken = extractCookieValue(signupRes.headers['set-cookie'], COOKIE_NAMES.CSRF_TOKEN);
  if (!accessToken || !csrfToken) {
    throw new Error('Expected session cookies after signup');
  }

  return {
    workspaceId: signupRes.body.data.workspace.id as string,
    userId: signupRes.body.data.user.id as string,
    cookieHeader: buildCookieHeader({
      [COOKIE_NAMES.ACCESS_TOKEN]: accessToken,
      [COOKIE_NAMES.CSRF_TOKEN]: csrfToken,
    }),
    csrfToken,
  };
}
