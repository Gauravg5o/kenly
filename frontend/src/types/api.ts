export type UserRole = 'owner' | 'member';
export type WorkspacePlan = 'free' | 'pro';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  emailVerified: boolean;
  workspaceId: string;
  createdAt: string;
}

export interface PublicWorkspace {
  id: string;
  name: string;
  slug: string;
  plan: WorkspacePlan;
  createdAt: string;
}

export interface AuthSessionData {
  user: PublicUser;
  workspace: PublicWorkspace;
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
