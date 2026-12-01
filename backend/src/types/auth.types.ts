import type { UserRole, WorkspacePlan } from '../config/constants.js';

export interface AuthContext {
  userId: string;
  workspaceId: string;
  role: UserRole;
}

export interface AccessTokenPayload {
  sub: string;
  workspaceId: string;
  role: UserRole;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  workspaceId: string;
  familyId: string;
  jti: string;
  type: 'refresh';
}

export interface PublicUserDto {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  emailVerified: boolean;
  workspaceId: string;
  createdAt: string;
}

export interface PublicWorkspaceDto {
  id: string;
  name: string;
  slug: string;
  plan: WorkspacePlan;
  createdAt: string;
}

export interface AuthSessionResult {
  user: PublicUserDto;
  workspace: PublicWorkspaceDto;
  accessToken: string;
  refreshToken: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}
