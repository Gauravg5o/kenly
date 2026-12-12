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

export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed';
export type DocumentMimeType = 'application/pdf' | 'text/plain';

export interface PublicDocument {
  id: string;
  workspaceId: string;
  name: string;
  mimeType: DocumentMimeType;
  sizeBytes: number;
  status: DocumentStatus;
  errorMessage: string | null;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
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
