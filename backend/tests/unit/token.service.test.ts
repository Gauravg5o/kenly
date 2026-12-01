import { describe, expect, it } from 'vitest';
import { UnauthorizedError } from '../../src/errors/AppError.js';
import {
  issueAccessToken,
  issueRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../src/services/token.service.js';

describe('Token service', () => {
  it('issues and verifies an access token with user and workspace claims', () => {
    const token = issueAccessToken('user-1', 'workspace-1', 'owner');
    const payload = verifyAccessToken(token);

    expect(payload.sub).toBe('user-1');
    expect(payload.workspaceId).toBe('workspace-1');
    expect(payload.role).toBe('owner');
    expect(payload.type).toBe('access');
  });

  it('issues and verifies a refresh token with family and token identifiers', () => {
    const token = issueRefreshToken('user-1', 'workspace-1', 'family-abc');
    const payload = verifyRefreshToken(token);

    expect(payload.sub).toBe('user-1');
    expect(payload.workspaceId).toBe('workspace-1');
    expect(payload.familyId).toBe('family-abc');
    expect(payload.jti.length).toBeGreaterThan(0);
    expect(payload.type).toBe('refresh');
  });

  it('rejects an access token when verified as a refresh token', () => {
    const accessToken = issueAccessToken('user-1', 'workspace-1', 'owner');
    expect(() => verifyRefreshToken(accessToken)).toThrow(UnauthorizedError);
  });

  it('rejects a malformed or tampered token', () => {
    expect(() => verifyAccessToken('not.a.valid.jwt')).toThrow(UnauthorizedError);
  });
});
