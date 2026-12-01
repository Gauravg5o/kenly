import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, UnauthorizedError } from '../../src/errors/AppError.js';
import { findUserByIdInWorkspace } from '../../src/repositories/user.repository.js';
import {
  getAuthenticatedSession,
  loginUser,
  logoutSession,
  rotateRefreshSession,
  signupWorkspaceOwner,
} from '../../src/services/auth.service.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';

describe('Auth service', () => {
  beforeAll(async () => {
    await startMemoryMongo();
  });

  beforeEach(async () => {
    await clearMemoryMongo();
  });

  afterAll(async () => {
    await stopMemoryMongo();
  });

  it('creates an isolated workspace and owner user on signup', async () => {
    const session = await signupWorkspaceOwner({
      name: 'Riya Sharma',
      email: 'riya@acme.test',
      password: 'strong-password-123',
      workspaceName: 'Acme Docs',
    });

    expect(session.user.email).toBe('riya@acme.test');
    expect(session.user.role).toBe('owner');
    expect(session.workspace.name).toBe('Acme Docs');
    expect(session.workspace.slug).toBe('acme-docs');
    expect(session.user.workspaceId).toBe(session.workspace.id);
    expect(session.accessToken.length).toBeGreaterThan(0);
    expect(session.refreshToken.length).toBeGreaterThan(0);
  });

  it('rejects signup when an account with the same email already exists', async () => {
    await signupWorkspaceOwner({
      name: 'Riya Sharma',
      email: 'riya@acme.test',
      password: 'strong-password-123',
      workspaceName: 'Acme Docs',
    });

    await expect(
      signupWorkspaceOwner({
        name: 'Duplicate User',
        email: 'riya@acme.test',
        password: 'another-password-123',
        workspaceName: 'Other Docs',
      }),
    ).rejects.toThrow(ConflictError);
  });

  it('authenticates an existing user with the correct password and rejects wrong passwords', async () => {
    await signupWorkspaceOwner({
      name: 'Riya Sharma',
      email: 'riya@acme.test',
      password: 'strong-password-123',
      workspaceName: 'Acme Docs',
    });

    const loggedIn = await loginUser({
      email: 'riya@acme.test',
      password: 'strong-password-123',
    });
    expect(loggedIn.user.email).toBe('riya@acme.test');

    await expect(
      loginUser({
        email: 'riya@acme.test',
        password: 'wrong-password',
      }),
    ).rejects.toThrow(UnauthorizedError);
  });

  it('rotates refresh tokens and revokes the token family if a rotated token is reused', async () => {
    const initial = await signupWorkspaceOwner({
      name: 'Riya Sharma',
      email: 'riya@acme.test',
      password: 'strong-password-123',
      workspaceName: 'Acme Docs',
    });

    const rotated = await rotateRefreshSession(initial.refreshToken);
    expect(rotated.refreshToken).not.toBe(initial.refreshToken);

    await expect(rotateRefreshSession(initial.refreshToken)).rejects.toThrow(
      /Refresh token reuse detected/,
    );

    await expect(rotateRefreshSession(rotated.refreshToken)).rejects.toThrow(UnauthorizedError);
  });

  it('invalidates the refresh token family on logout', async () => {
    const session = await signupWorkspaceOwner({
      name: 'Riya Sharma',
      email: 'riya@acme.test',
      password: 'strong-password-123',
      workspaceName: 'Acme Docs',
    });

    await logoutSession(session.refreshToken);
    await expect(rotateRefreshSession(session.refreshToken)).rejects.toThrow(UnauthorizedError);
  });

  it('prevents resolving a user from another workspace', async () => {
    const first = await signupWorkspaceOwner({
      name: 'Tenant One',
      email: 'one@tenant.test',
      password: 'strong-password-123',
      workspaceName: 'Tenant One',
    });
    const second = await signupWorkspaceOwner({
      name: 'Tenant Two',
      email: 'two@tenant.test',
      password: 'strong-password-123',
      workspaceName: 'Tenant Two',
    });

    const crossTenantLookup = await findUserByIdInWorkspace(first.user.id, second.workspace.id);
    expect(crossTenantLookup).toBeNull();

    await expect(
      getAuthenticatedSession({
        userId: first.user.id,
        workspaceId: second.workspace.id,
        role: 'owner',
      }),
    ).rejects.toThrow(UnauthorizedError);
  });
});
