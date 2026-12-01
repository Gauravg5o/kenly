import crypto from 'node:crypto';
import argon2 from 'argon2';
import { Types } from 'mongoose';
import { ERROR_CODES, PASSWORD_HASH_OPTIONS, TOKEN_TTL } from '../config/constants.js';
import { ConflictError, UnauthorizedError } from '../errors/AppError.js';
import type { UserDocument } from '../models/user.model.js';
import type { WorkspaceDocument } from '../models/workspace.model.js';
import {
  createRefreshTokenRecord,
  findRefreshTokenByHash,
  revokeRefreshTokenByHash,
  revokeRefreshTokenFamily,
} from '../repositories/refreshToken.repository.js';
import {
  createUser,
  findUserByEmail,
  findUserByEmailWithPassword,
  findUserByIdInWorkspace,
} from '../repositories/user.repository.js';
import {
  createWorkspace,
  deleteWorkspaceById,
  findWorkspaceById,
  findWorkspaceBySlug,
} from '../repositories/workspace.repository.js';
import type { LoginInput, SignupInput } from '../schemas/auth.schema.js';
import { generateOpaqueToken, hashToken } from '../security/tokenCrypto.js';
import type {
  AuthContext,
  AuthSessionResult,
  PublicUserDto,
  PublicWorkspaceDto,
} from '../types/auth.types.js';
import { issueAccessToken, issueRefreshToken, verifyRefreshToken } from './token.service.js';

const SLUG_SUFFIX_BYTES = 3;

function toPublicUserDto(user: UserDocument): PublicUserDto {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    emailVerified: user.emailVerified,
    workspaceId: user.workspaceId.toString(),
    createdAt: user.createdAt.toISOString(),
  };
}

function toPublicWorkspaceDto(workspace: WorkspaceDocument): PublicWorkspaceDto {
  return {
    id: workspace._id.toString(),
    name: workspace.name,
    slug: workspace.slug,
    plan: workspace.plan,
    createdAt: workspace.createdAt.toISOString(),
  };
}

function slugifyWorkspaceName(name: string): string {
  const normalized = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized.length > 0 ? normalized : 'workspace';
}

async function generateUniqueSlug(workspaceName: string): Promise<string> {
  const baseSlug = slugifyWorkspaceName(workspaceName);
  const existing = await findWorkspaceBySlug(baseSlug);
  if (!existing) {
    return baseSlug;
  }
  return `${baseSlug}-${generateOpaqueToken(SLUG_SUFFIX_BYTES)}`;
}

async function createPersistedAuthSession(
  user: UserDocument,
  workspace: WorkspaceDocument,
  familyId: string,
): Promise<AuthSessionResult> {
  const userId = user._id.toString();
  const workspaceId = workspace._id.toString();
  const accessToken = issueAccessToken(userId, workspaceId, user.role);
  const refreshToken = issueRefreshToken(userId, workspaceId, familyId);

  await createRefreshTokenRecord({
    userId: user._id,
    workspaceId: workspace._id,
    tokenHash: hashToken(refreshToken),
    familyId,
    expiresAt: new Date(Date.now() + TOKEN_TTL.REFRESH_MS),
  });

  return {
    user: toPublicUserDto(user),
    workspace: toPublicWorkspaceDto(workspace),
    accessToken,
    refreshToken,
  };
}

export async function signupWorkspaceOwner(input: SignupInput): Promise<AuthSessionResult> {
  const existingUser = await findUserByEmail(input.email);
  if (existingUser) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
    ...PASSWORD_HASH_OPTIONS,
  });

  const workspaceId = new Types.ObjectId();
  const userId = new Types.ObjectId();
  const slug = await generateUniqueSlug(input.workspaceName);

  const workspace = await createWorkspace({
    id: workspaceId,
    name: input.workspaceName,
    slug,
    ownerId: userId,
  });

  let user: UserDocument;
  try {
    user = await createUser({
      id: userId,
      email: input.email,
      passwordHash,
      name: input.name,
      workspaceId: workspace._id,
      role: 'owner',
    });
  } catch (err) {
    // Compensating cleanup keeps standalone MongoDB and Atlas consistent without requiring a replica set.
    await deleteWorkspaceById(workspace._id);
    throw err;
  }

  return createPersistedAuthSession(user, workspace, crypto.randomUUID());
}

export async function loginUser(input: LoginInput): Promise<AuthSessionResult> {
  const user = await findUserByEmailWithPassword(input.email);
  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const isPasswordValid = await argon2.verify(user.passwordHash, input.password);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const workspace = await findWorkspaceById(user.workspaceId.toString());
  if (!workspace) {
    throw new UnauthorizedError('Workspace is unavailable');
  }

  return createPersistedAuthSession(user, workspace, crypto.randomUUID());
}

export async function rotateRefreshSession(rawRefreshToken: string): Promise<AuthSessionResult> {
  const payload = verifyRefreshToken(rawRefreshToken);
  const tokenHash = hashToken(rawRefreshToken);
  const storedToken = await findRefreshTokenByHash(tokenHash);

  if (!storedToken) {
    throw new UnauthorizedError('Refresh session is invalid');
  }

  if (storedToken.revokedAt !== null) {
    await revokeRefreshTokenFamily(storedToken.familyId, storedToken.workspaceId, new Date());
    throw new UnauthorizedError('Refresh token reuse detected', ERROR_CODES.TOKEN_REUSE_DETECTED);
  }

  if (storedToken.expiresAt.getTime() <= Date.now()) {
    throw new UnauthorizedError('Refresh session has expired');
  }

  await revokeRefreshTokenByHash(tokenHash, new Date());

  const user = await findUserByIdInWorkspace(payload.sub, payload.workspaceId);
  const workspace = await findWorkspaceById(payload.workspaceId);
  if (!user || !workspace) {
    throw new UnauthorizedError('Session user or workspace not found');
  }

  return createPersistedAuthSession(user, workspace, storedToken.familyId);
}

export async function logoutSession(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }
  const storedToken = await findRefreshTokenByHash(hashToken(rawRefreshToken));
  if (!storedToken) {
    return;
  }
  await revokeRefreshTokenFamily(storedToken.familyId, storedToken.workspaceId, new Date());
}

export async function getAuthenticatedSession(
  auth: AuthContext,
): Promise<{ user: PublicUserDto; workspace: PublicWorkspaceDto }> {
  const user = await findUserByIdInWorkspace(auth.userId, auth.workspaceId);
  const workspace = await findWorkspaceById(auth.workspaceId);
  if (!user || !workspace) {
    throw new UnauthorizedError('Session user or workspace not found');
  }
  return {
    user: toPublicUserDto(user),
    workspace: toPublicWorkspaceDto(workspace),
  };
}
