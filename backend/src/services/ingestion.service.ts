import mongoose from 'mongoose';
import { INGESTION } from '../config/constants.js';
import { logger } from '../config/logger.js';
import {
  deleteChunksByDocumentInWorkspace,
  insertChunksForDocument,
} from '../repositories/chunk.repository.js';
import {
  findDocumentByIdInWorkspace,
  markDocumentFailed,
  markDocumentProcessing,
  markDocumentReady,
  recoverInterruptedDocuments,
} from '../repositories/document.repository.js';
import type { TextChunk } from '../types/rag.types.js';
import { chunkDocumentText } from './chunking.service.js';
import { type EmbeddingProvider, getEmbeddingProvider } from './embeddingProvider.js';

interface QueuedIngestionJob {
  documentId: string;
  workspaceId: string;
}

const ingestionQueue: QueuedIngestionJob[] = [];
let activeIngestionWorker = false;
let activeDrainPromise: Promise<void> | null = null;
let acceptingJobs = true;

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
    if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) {
      logger.warn({ documentId, workspaceId }, 'Aborted ingestion cleanup after DB disconnect');
      return;
    }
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
    while (acceptingJobs && ingestionQueue.length > 0) {
      const nextJob = ingestionQueue.shift();
      if (!nextJob) {
        continue;
      }
      await processDocumentIngestion(nextJob.documentId, nextJob.workspaceId);
    }
  } finally {
    activeIngestionWorker = false;
    activeDrainPromise = null;
  }
}

export function enqueueDocumentIngestion(documentId: string, workspaceId: string): void {
  if (!acceptingJobs) {
    return;
  }
  ingestionQueue.push({ documentId, workspaceId });
  if (!activeDrainPromise) {
    activeDrainPromise = drainIngestionQueue();
  }
}

export async function drainActiveIngestionBeforeShutdown(): Promise<void> {
  acceptingJobs = false;
  ingestionQueue.length = 0;
  if (activeDrainPromise) {
    await activeDrainPromise;
  }
}

export async function recoverInterruptedDocumentsOnStartup(): Promise<number> {
  const recoveredCount = await recoverInterruptedDocuments(INGESTION.RESTART_INTERRUPTED_MESSAGE);
  if (recoveredCount > 0) {
    logger.warn({ recoveredCount }, 'Marked interrupted processing documents as failed on startup');
  }
  return recoveredCount;
}
