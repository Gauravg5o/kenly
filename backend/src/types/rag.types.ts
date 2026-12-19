import type { DocumentMimeType, DocumentStatus } from '../config/constants.js';

export interface PublicDocumentDto {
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

export interface TextChunk {
  index: number;
  text: string;
  tokenCount: number;
}

export interface RetrievedChunkMatch {
  chunkId: string;
  documentId: string;
  documentName: string;
  index: number;
  text: string;
  tokenCount: number;
  score: number;
}
