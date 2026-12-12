import { ERROR_CODES, INGESTION } from '../config/constants.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors/AppError.js';
import type { DocumentRecord } from '../models/document.model.js';
import {
  deleteChunksByDocumentInWorkspace,
  insertChunksForDocument,
} from '../repositories/chunk.repository.js';
import {
  countDocumentsInWorkspace,
  createDocument,
  deleteDocumentInWorkspace,
  findDocumentByIdInWorkspace,
  listDocumentsInWorkspace,
  markDocumentFailed,
  markDocumentProcessing,
  markDocumentReady,
  recoverInterruptedDocuments,
  resetFailedDocumentForRetry,
} from '../repositories/document.repository.js';
import { validateAndNormalizeUpload } from '../security/fileValidation.js';
import type { PublicDocumentDto, TextChunk } from '../types/rag.types.js';
import { chunkDocumentText } from './chunking.service.js';
import { type EmbeddingProvider, getEmbeddingProvider } from './embeddingProvider.js';
import { extractTextFromUpload } from './textExtraction.service.js';

interface QueuedIngestionJob {
  documentId: string;
  workspaceId: string;
}

const ingestionQueue: QueuedIngestionJob[] = [];
let activeIngestionWorker = false;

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

async function embedAndPersistChunks(
  documentId: string,
  workspaceId: string,
  chunks: ReadonlyArray<TextChunk>,
  embeddingProvider: EmbeddingProvider,
): Promise<void> {
  await deleteChunksByDocumentInWorkspace(documentId, workspaceId);
  const embeddings = await embeddingProvider.embedDocuments(chunks.map((chunk) => chunk.text));

  // Re-check document existence so concurrent deletion never leaves orphan chunks.
  const stillExists = await findDocumentByIdInWorkspace(documentId, workspaceId);
  if (!stillExists) {
    return;
  }

  await insertChunksForDocument(
    chunks.map((chunk, idx) => ({
      workspaceId,
      documentId,
      index: chunk.index,
      text: chunk.text,
      tokenCount: chunk.tokenCount,
      embedding: embeddings[idx] ?? [],
    })),
  );

  const updated = await markDocumentReady(documentId, workspaceId, chunks.length);
  if (!updated) {
    await deleteChunksByDocumentInWorkspace(documentId, workspaceId);
  }
}

export async function processDocumentIngestion(
  documentId: string,
  workspaceId: string,
  embeddingProvider: EmbeddingProvider = getEmbeddingProvider(),
): Promise<void> {
  const document = await findDocumentByIdInWorkspace(documentId, workspaceId, true);
  if (!document) {
    return;
  }

  await markDocumentProcessing(documentId, workspaceId);

  try {
    const chunks = chunkDocumentText(document.sourceText ?? '');
    if (chunks.length === 0) {
      await markDocumentFailed(documentId, workspaceId, 'Document produced no text chunks');
      return;
    }
    await embedAndPersistChunks(documentId, workspaceId, chunks, embeddingProvider);
  } catch (err) {
    await deleteChunksByDocumentInWorkspace(documentId, workspaceId);
    const message = err instanceof Error ? err.message : 'Document ingestion failed';
    await markDocumentFailed(documentId, workspaceId, message);
    logger.warn({ documentId, workspaceId, err }, 'Document ingestion failed');
  }
}

async function drainIngestionQueue(): Promise<void> {
  if (activeIngestionWorker) {
    return;
  }
  activeIngestionWorker = true;
  try {
    while (ingestionQueue.length > 0) {
      const nextJob = ingestionQueue.shift();
      if (!nextJob) {
        continue;
      }
      await processDocumentIngestion(nextJob.documentId, nextJob.workspaceId);
    }
  } finally {
    activeIngestionWorker = false;
  }
}

function enqueueDocumentIngestion(documentId: string, workspaceId: string): void {
  ingestionQueue.push({ documentId, workspaceId });
  void drainIngestionQueue();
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

export async function recoverInterruptedDocumentsOnStartup(): Promise<number> {
  const recoveredCount = await recoverInterruptedDocuments(INGESTION.RESTART_INTERRUPTED_MESSAGE);
  if (recoveredCount > 0) {
    logger.warn({ recoveredCount }, 'Marked interrupted processing documents as failed on startup');
  }
  return recoveredCount;
}
