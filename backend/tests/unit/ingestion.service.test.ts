import { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  countChunksByDocumentInWorkspace,
  insertChunksForDocument,
} from '../../src/repositories/chunk.repository.js';
import {
  createDocument,
  deleteDocumentInWorkspace,
  findDocumentByIdInWorkspace,
  markDocumentProcessing,
} from '../../src/repositories/document.repository.js';
import type { EmbeddingProvider } from '../../src/services/embeddingProvider.js';
import { retryFailedDocument } from '../../src/services/document.service.js';
import {
  processDocumentIngestion,
  recoverInterruptedDocumentsOnStartup,
} from '../../src/services/ingestion.service.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';

describe('Ingestion service', () => {
  const workspaceId = new Types.ObjectId().toString();
  const userId = new Types.ObjectId().toString();

  beforeAll(async () => {
    await startMemoryMongo();
  });

  beforeEach(async () => {
    await clearMemoryMongo();
  });

  afterAll(async () => {
    await stopMemoryMongo();
  });

  it('transitions a document from pending to processing to ready and clears sourceText', async () => {
    const doc = await createDocument({
      workspaceId,
      uploadedBy: userId,
      name: 'handbook.txt',
      mimeType: 'text/plain',
      sizeBytes: 128,
      sourceText: 'Kenly answers questions strictly from uploaded workspace documents.',
    });

    const fakeProvider: EmbeddingProvider = {
      embedDocuments: vi.fn(async (texts) => texts.map(() => [0.5, 0.5, 0.5, 0.5])),
      embedQuery: vi.fn(async () => [0.5, 0.5, 0.5, 0.5]),
    };

    await processDocumentIngestion(doc._id.toString(), workspaceId, fakeProvider);

    const updated = await findDocumentByIdInWorkspace(doc._id.toString(), workspaceId, true);
    expect(updated?.status).toBe('ready');
    expect(updated?.chunkCount).toBe(1);
    expect(updated?.errorMessage).toBeNull();
    expect(updated?.sourceText).toBeUndefined();

    const chunkCount = await countChunksByDocumentInWorkspace(doc._id.toString(), workspaceId);
    expect(chunkCount).toBe(1);
  });

  it('marks a document failed and removes chunks when embedding fails', async () => {
    const doc = await createDocument({
      workspaceId,
      uploadedBy: userId,
      name: 'broken.txt',
      mimeType: 'text/plain',
      sizeBytes: 64,
      sourceText: 'Some valid content that fails during embedding.',
    });

    const failingProvider: EmbeddingProvider = {
      embedDocuments: vi.fn(async () => {
        throw new Error('Gemini embedding rate limit exceeded');
      }),
      embedQuery: vi.fn(async () => []),
    };

    await processDocumentIngestion(doc._id.toString(), workspaceId, failingProvider);

    const updated = await findDocumentByIdInWorkspace(doc._id.toString(), workspaceId, true);
    expect(updated?.status).toBe('failed');
    expect(updated?.errorMessage).toContain('Gemini embedding rate limit exceeded');
    expect(updated?.sourceText).toBe('Some valid content that fails during embedding.');
    expect(await countChunksByDocumentInWorkspace(doc._id.toString(), workspaceId)).toBe(0);
  });

  it('deletes existing chunks before retrying a failed document', async () => {
    const doc = await createDocument({
      workspaceId,
      uploadedBy: userId,
      name: 'retry-doc.txt',
      mimeType: 'text/plain',
      sizeBytes: 100,
      sourceText: 'Retry content.',
    });
    const docId = doc._id.toString();

    await insertChunksForDocument([
      {
        workspaceId,
        documentId: docId,
        index: 0,
        text: 'stale chunk',
        tokenCount: 2,
        embedding: [1, 0, 0, 0],
      },
    ]);

    const failingProvider: EmbeddingProvider = {
      embedDocuments: vi.fn(async () => {
        throw new Error('Temporary failure');
      }),
      embedQuery: vi.fn(async () => []),
    };
    await processDocumentIngestion(docId, workspaceId, failingProvider);
    expect(await countChunksByDocumentInWorkspace(docId, workspaceId)).toBe(0);

    // Re-insert a stale chunk to prove retryDocumentIngestion itself clears chunks before enqueueing.
    await insertChunksForDocument([
      {
        workspaceId,
        documentId: docId,
        index: 0,
        text: 'orphan chunk before retry',
        tokenCount: 3,
        embedding: [1, 0, 0, 0],
      },
    ]);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ embeddings: [{ values: new Array(768).fill(0.1) }] }), {
        status: 200,
      }),
    );

    const retried = await retryFailedDocument(docId, workspaceId);
    expect(retried.status).toBe('pending');
    for (let i = 0; i < 30; i += 1) {
      const current = await findDocumentByIdInWorkspace(docId, workspaceId);
      if (current?.status === 'ready') {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    const afterRetry = await findDocumentByIdInWorkspace(docId, workspaceId);
    expect(afterRetry?.status).toBe('ready');
    expect(await countChunksByDocumentInWorkspace(docId, workspaceId)).toBe(1);
    vi.restoreAllMocks();
  });

  it('avoids inserting orphan chunks if a document is deleted during embedding', async () => {
    const doc = await createDocument({
      workspaceId,
      uploadedBy: userId,
      name: 'deleted-mid-flight.txt',
      mimeType: 'text/plain',
      sizeBytes: 80,
      sourceText: 'Content being deleted while embedding runs.',
    });
    const docId = doc._id.toString();

    const deletingProvider: EmbeddingProvider = {
      embedDocuments: vi.fn(async (texts) => {
        await deleteDocumentInWorkspace(docId, workspaceId);
        return texts.map(() => [0.5, 0.5, 0.5, 0.5]);
      }),
      embedQuery: vi.fn(async () => []),
    };

    await processDocumentIngestion(docId, workspaceId, deletingProvider);

    expect(await findDocumentByIdInWorkspace(docId, workspaceId)).toBeNull();
    expect(await countChunksByDocumentInWorkspace(docId, workspaceId)).toBe(0);
  });

  it('marks documents stuck in processing as failed on server startup recovery', async () => {
    const doc = await createDocument({
      workspaceId,
      uploadedBy: userId,
      name: 'stuck.txt',
      mimeType: 'text/plain',
      sizeBytes: 40,
      sourceText: 'In progress before restart.',
    });
    await markDocumentProcessing(doc._id.toString(), workspaceId);

    const recovered = await recoverInterruptedDocumentsOnStartup();
    expect(recovered).toBe(1);

    const updated = await findDocumentByIdInWorkspace(doc._id.toString(), workspaceId);
    expect(updated?.status).toBe('failed');
    expect(updated?.errorMessage).toContain('server restart');
  });
});
