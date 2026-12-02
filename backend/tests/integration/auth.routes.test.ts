import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import {
  COOKIE_NAMES,
  CSRF_HEADER_NAME,
  PROXY_SECRET_HEADER_NAME,
} from '../../src/config/constants.js';
import { env } from '../../src/config/env.js';
import { buildCookieHeader, extractCookieValue } from '../setup/cookieJar.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';

interface CsrfSession {
  csrfToken: string;
  cookieHeader: string;
}

async function fetchCsrfSession(app: ReturnType<typeof createApp>): Promise<CsrfSession> {
  const response = await request(app)
    .get('/api/v1/auth/csrf')
    .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET);
  const csrfToken = extractCookieValue(response.headers['set-cookie'], COOKIE_NAMES.CSRF_TOKEN);
  if (!csrfToken) {
    throw new Error('Expected CSRF cookie to be set');
  }
  return {
    csrfToken,
    cookieHeader: buildCookieHeader({ [COOKIE_NAMES.CSRF_TOKEN]: csrfToken }),
  };
}

describe('Auth routes', () => {
  const app = createApp();

  beforeAll(async () => {
    await startMemoryMongo();
  });

  beforeEach(async () => {
    await clearMemoryMongo();
  });

  afterAll(async () => {
    await stopMemoryMongo();
  });

  it('rejects state-changing requests without a valid CSRF token', async () => {
    const response = await request(app)
      .post('/api/v1/auth/signup')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .send({
        name: 'Riya Sharma',
        email: 'riya@acme.test',
        password: 'strong-password-123',
        workspaceName: 'Acme Docs',
      });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_INVALID');
  });

  it('creates an account, protects /me, rotates refresh tokens, and logs out cleanly', async () => {
    const csrf = await fetchCsrfSession(app);

    const signupResponse = await request(app)
      .post('/api/v1/auth/signup')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', csrf.cookieHeader)
      .set(CSRF_HEADER_NAME, csrf.csrfToken)
      .send({
        name: 'Riya Sharma',
        email: 'riya@acme.test',
        password: 'strong-password-123',
        workspaceName: 'Acme Docs',
      });

    expect(signupResponse.status).toBe(201);
    expect(signupResponse.body.success).toBe(true);
    expect(signupResponse.body.data.user.email).toBe('riya@acme.test');
    expect(signupResponse.body.data.user.passwordHash).toBeUndefined();

    const accessCookie = extractCookieValue(
      signupResponse.headers['set-cookie'],
      COOKIE_NAMES.ACCESS_TOKEN,
    );
    const refreshCookie = extractCookieValue(
      signupResponse.headers['set-cookie'],
      COOKIE_NAMES.REFRESH_TOKEN,
    );
    const nextCsrf = extractCookieValue(
      signupResponse.headers['set-cookie'],
      COOKIE_NAMES.CSRF_TOKEN,
    );
    expect(accessCookie).not.toBeNull();
    expect(refreshCookie).not.toBeNull();
    expect(nextCsrf).not.toBeNull();

    const rawSetCookies = Array.isArray(signupResponse.headers['set-cookie'])
      ? signupResponse.headers['set-cookie']
      : [];
    const accessHeader = rawSetCookies.find((cookie) =>
      cookie.startsWith(`${COOKIE_NAMES.ACCESS_TOKEN}=`),
    );
    const csrfHeader = rawSetCookies.find((cookie) =>
      cookie.startsWith(`${COOKIE_NAMES.CSRF_TOKEN}=`),
    );
    expect(accessHeader).toContain('HttpOnly');
    expect(accessHeader).toContain('SameSite=Lax');
    expect(accessHeader).not.toContain('Domain=');
    expect(csrfHeader).toContain('SameSite=Lax');
    expect(csrfHeader).not.toContain('HttpOnly');

    const unauthMe = await request(app)
      .get('/api/v1/auth/me')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET);
    expect(unauthMe.status).toBe(401);

    const authMe = await request(app)
      .get('/api/v1/auth/me')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', buildCookieHeader({ [COOKIE_NAMES.ACCESS_TOKEN]: accessCookie }));
    expect(authMe.status).toBe(200);
    expect(authMe.body.data.workspace.slug).toBe('acme-docs');

    const refreshResponse = await request(app)
      .post('/api/v1/auth/refresh')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set(
        'Cookie',
        buildCookieHeader({
          [COOKIE_NAMES.REFRESH_TOKEN]: refreshCookie,
          [COOKIE_NAMES.CSRF_TOKEN]: nextCsrf,
        }),
      )
      .set(CSRF_HEADER_NAME, nextCsrf ?? '');

    expect(refreshResponse.status).toBe(200);
    const rotatedRefresh = extractCookieValue(
      refreshResponse.headers['set-cookie'],
      COOKIE_NAMES.REFRESH_TOKEN,
    );
    const rotatedCsrf = extractCookieValue(
      refreshResponse.headers['set-cookie'],
      COOKIE_NAMES.CSRF_TOKEN,
    );
    expect(rotatedRefresh).not.toBe(refreshCookie);

    const logoutResponse = await request(app)
      .post('/api/v1/auth/logout')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set(
        'Cookie',
        buildCookieHeader({
          [COOKIE_NAMES.REFRESH_TOKEN]: rotatedRefresh,
          [COOKIE_NAMES.CSRF_TOKEN]: rotatedCsrf,
        }),
      )
      .set(CSRF_HEADER_NAME, rotatedCsrf ?? '');

    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.body.data.loggedOut).toBe(true);

    const reuseAfterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set(
        'Cookie',
        buildCookieHeader({
          [COOKIE_NAMES.REFRESH_TOKEN]: rotatedRefresh,
          [COOKIE_NAMES.CSRF_TOKEN]: nextCsrf,
        }),
      )
      .set(CSRF_HEADER_NAME, nextCsrf ?? '');

    expect(reuseAfterLogout.status).toBe(401);
  });

  it('rejects login with invalid credentials', async () => {
    const csrf = await fetchCsrfSession(app);

    await request(app)
      .post('/api/v1/auth/signup')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', csrf.cookieHeader)
      .set(CSRF_HEADER_NAME, csrf.csrfToken)
      .send({
        name: 'Riya Sharma',
        email: 'riya@acme.test',
        password: 'strong-password-123',
        workspaceName: 'Acme Docs',
      });

    const nextCsrf = await fetchCsrfSession(app);
    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', nextCsrf.cookieHeader)
      .set(CSRF_HEADER_NAME, nextCsrf.csrfToken)
      .send({
        email: 'riya@acme.test',
        password: 'wrong-password',
      });

    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('UNAUTHORIZED');
  });
});
