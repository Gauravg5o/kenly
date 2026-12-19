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

export type MessageRole = 'user' | 'assistant';

export interface Citation {
  documentId: string;
  documentName: string;
  chunkIndex: number;
  score: number;
}

export interface PublicConversation {
  id: string;
  workspaceId: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicMessage {
  id: string;
  workspaceId: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  citations: Citation[];
  createdAt: string;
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
