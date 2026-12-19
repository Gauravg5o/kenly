import type { MessageRole } from '../config/constants.js';

export interface CitationDto {
  documentId: string;
  documentName: string;
  chunkIndex: number;
  score: number;
}

export interface PublicConversationDto {
  id: string;
  workspaceId: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicMessageDto {
  id: string;
  workspaceId: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  citations: CitationDto[];
  createdAt: string;
}

export interface ChatTurnInput {
  role: MessageRole;
  content: string;
}

export interface ChatGenerationParams {
  systemInstruction: string;
  messages: ReadonlyArray<ChatTurnInput>;
  signal?: AbortSignal | undefined;
}
