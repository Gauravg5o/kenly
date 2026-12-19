import { ERROR_CODES } from '../config/constants.js';
import { env } from '../config/env.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors/AppError.js';
import type { DocumentRecord } from '../models/document.model.js';
import { deleteChunksByDocumentInWorkspace } from '../repositories/chunk.repository.js';
import {
  countDocumentsInWorkspace,
  createDocument,
  deleteDocumentInWorkspace,
  findDocumentByIdInWorkspace,
  listDocumentsInWorkspace,
  resetFailedDocumentForRetry,
} from '../repositories/document.repository.js';
import { validateAndNormalizeUpload } from '../security/fileValidation.js';
import type { PublicDocumentDto } from '../types/rag.types.js';
import { enqueueDocumentIngestion } from './ingestion.service.js';
import { extractTextFromUpload } from './textExtraction.service.js';

function toPublicDocumentDto(document: DocumentRecord): PublicDocumentDto {
  return {
    id: document._id.toString(),
    workspaceId: document.workspaceId.toString(),
    name: document.name,
    mimeType: document.mimeType,
    sizeBytes: document.sizeBytes,
    status: document.status,
    errorMessage: document.errorMessage,
    chunkCount: document.chunkCount,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

export async function uploadAndQueueDocument(
  workspaceId: string,
  userId: string,
  file: Express.Multer.File | undefined,
): Promise<PublicDocumentDto> {
  const existingCount = await countDocumentsInWorkspace(workspaceId);
  if (existingCount >= env.MAX_DOCUMENTS_PER_WORKSPACE) {
    throw new ForbiddenError(
      `Workspace document limit reached (maximum ${env.MAX_DOCUMENTS_PER_WORKSPACE} documents)`,
      ERROR_CODES.DOCUMENT_LIMIT_REACHED,
    );
  }

  const validated = validateAndNormalizeUpload(file);
  const sourceText = await extractTextFromUpload(validated.buffer, validated.mimeType);

  const document = await createDocument({
    workspaceId,
    uploadedBy: userId,
    name: validated.sanitizedName,
    mimeType: validated.mimeType,
    sizeBytes: validated.sizeBytes,
    sourceText,
  });

  enqueueDocumentIngestion(document._id.toString(), workspaceId);
  return toPublicDocumentDto(document);
}

export async function listWorkspaceDocuments(workspaceId: string): Promise<PublicDocumentDto[]> {
  const documents = await listDocumentsInWorkspace(workspaceId);
  return documents.map(toPublicDocumentDto);
}

export async function getWorkspaceDocument(
  documentId: string,
  workspaceId: string,
): Promise<PublicDocumentDto> {
  const document = await findDocumentByIdInWorkspace(documentId, workspaceId);
  if (!document) {
    throw new NotFoundError('Document not found');
  }
  return toPublicDocumentDto(document);
}

export async function deleteWorkspaceDocument(
  documentId: string,
  workspaceId: string,
): Promise<void> {
  const deleted = await deleteDocumentInWorkspace(documentId, workspaceId);
  if (!deleted) {
    throw new NotFoundError('Document not found');
  }
  await deleteChunksByDocumentInWorkspace(documentId, workspaceId);
}

export async function retryFailedDocument(
  documentId: string,
  workspaceId: string,
): Promise<PublicDocumentDto> {
  const existing = await findDocumentByIdInWorkspace(documentId, workspaceId);
  if (!existing) {
    throw new NotFoundError('Document not found');
  }
  if (existing.status !== 'failed') {
    throw new ConflictError('Only failed documents can be retried');
  }

  // Delete prior chunks before re-ingesting so {workspaceId, documentId, index} never collides.
  await deleteChunksByDocumentInWorkspace(documentId, workspaceId);
  const resetDocument = await resetFailedDocumentForRetry(documentId, workspaceId);
  if (!resetDocument) {
    throw new ConflictError('Document status changed before retry could start');
  }

  enqueueDocumentIngestion(documentId, workspaceId);
  return toPublicDocumentDto(resetDocument);
}
