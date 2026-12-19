import express from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import {
  CSRF_HEADER_NAME,
  INGESTION,
  PROXY_SECRET_HEADER_NAME,
} from '../../src/config/constants.js';
import { env } from '../../src/config/env.js';
import { createGlobalRateLimiter } from '../../src/middleware/security.middleware.js';
import { countChunksByDocumentInWorkspace } from '../../src/repositories/chunk.repository.js';
import {
  findDocumentByIdInWorkspace,
  markDocumentFailed,
} from '../../src/repositories/document.repository.js';
import { createAuthenticatedWorkspace } from '../setup/authSession.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';
import { createMinimalPdfBuffer } from '../setup/testPdf.js';

async function waitForDocumentStatus(
  app: ReturnType<typeof createApp>,
  documentId: string,
  cookieHeader: string,
  expectedStatuses: ReadonlyArray<string>,
): Promise<string> {
  for (let i = 0; i < 30; i += 1) {
    const res = await request(app)
      .get(`/api/v1/documents/${documentId}`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', cookieHeader);
    const status = res.body?.data?.document?.status as string;
    if (expectedStatuses.includes(status)) {
      return status;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error('Timed out waiting for document ingestion status');
}

describe('Document routes', () => {
  const app = createApp();

  beforeAll(async () => {
    await startMemoryMongo();
  });

  beforeEach(async () => {
    await clearMemoryMongo();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        requests?: unknown[];
      };
      if (Array.isArray(body.requests)) {
        return new Response(
          JSON.stringify({
            embeddings: body.requests.map(() => ({
              values: new Array(env.EMBEDDING_DIMENSIONS).fill(0.1),
            })),
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          embedding: { values: new Array(env.EMBEDDING_DIMENSIONS).fill(0.1) },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await stopMemoryMongo();
  });

  it('uploads a TXT file, sanitizes filename, completes ingestion, and removes chunks on delete', async () => {
    const session = await createAuthenticatedWorkspace(app, {
      name: 'Alice Dev',
      email: 'alice@kenly.test',
      workspaceName: 'Alice Docs',
    });

    const uploadRes = await request(app)
      .post('/api/v1/documents')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .attach('file', Buffer.from('Kenly indexes workspace documents securely.', 'utf8'), {
        filename: '../weird<name>?.txt',
        contentType: 'text/plain',
      });

    expect(uploadRes.status).toBe(202);
    const documentId = uploadRes.body.data.document.id as string;
    expect(uploadRes.body.data.document.name).toBe('weird_name__.txt');
    expect(uploadRes.body.data.document.status).toBe('pending');

    const settledStatus = await waitForDocumentStatus(app, documentId, session.cookieHeader, [
      'ready',
    ]);
    expect(settledStatus).toBe('ready');
    expect(await countChunksByDocumentInWorkspace(documentId, session.workspaceId)).toBe(1);

    const listRes = await request(app)
      .get('/api/v1/documents')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.documents).toHaveLength(1);
    expect(listRes.body.data.documents[0].chunkCount).toBe(1);

    const deleteRes = await request(app)
      .delete(`/api/v1/documents/${documentId}`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken);
    expect(deleteRes.status).toBe(200);
    expect(await countChunksByDocumentInWorkspace(documentId, session.workspaceId)).toBe(0);
  });

  it('accepts a valid PDF upload and completes ingestion', async () => {
    const session = await createAuthenticatedWorkspace(app, {
      name: 'Pdf Owner',
      email: 'pdf@kenly.test',
      workspaceName: 'Pdf Docs',
    });

    const pdfBuffer = createMinimalPdfBuffer('Kenly PDF ingestion test content.');
    const uploadRes = await request(app)
      .post('/api/v1/documents')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .attach('file', pdfBuffer, {
        filename: 'guide.pdf',
        contentType: 'application/pdf',
      });

    expect(uploadRes.status).toBe(202);
    const documentId = uploadRes.body.data.document.id as string;
    const settledStatus = await waitForDocumentStatus(app, documentId, session.cookieHeader, [
      'ready',
    ]);
    expect(settledStatus).toBe('ready');
  });

  it('rejects spoofed magic bytes, unsupported extensions, and oversized files', async () => {
    const session = await createAuthenticatedWorkspace(app, {
      name: 'Validator',
      email: 'val@kenly.test',
      workspaceName: 'Validator WS',
    });

    const spoofedPdf = await request(app)
      .post('/api/v1/documents')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(spoofedPdf.status).toBe(400);

    const unsupportedExt = await request(app)
      .post('/api/v1/documents')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .attach('file', Buffer.from('{"hello":"world"}', 'utf8'), {
        filename: 'data.json',
        contentType: 'application/json',
      });
    expect(unsupportedExt.status).toBe(400);

    const oversized = await request(app)
      .post('/api/v1/documents')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .attach('file', Buffer.alloc(INGESTION.MAX_UPLOAD_BYTES + 1, 0x61), {
        filename: 'huge.txt',
        contentType: 'text/plain',
      });
    expect(oversized.status).toBe(413);
  });

  it('enforces the per-workspace document upload limit', async () => {
    const session = await createAuthenticatedWorkspace(app, {
      name: 'Limit Tester',
      email: 'limit@kenly.test',
      workspaceName: 'Limit WS',
    });

    const originalLimit = env.MAX_DOCUMENTS_PER_WORKSPACE;
    env.MAX_DOCUMENTS_PER_WORKSPACE = 1;
    try {
      const firstUpload = await request(app)
        .post('/api/v1/documents')
        .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
        .set('Cookie', session.cookieHeader)
        .set(CSRF_HEADER_NAME, session.csrfToken)
        .attach('file', Buffer.from('First doc', 'utf8'), {
          filename: 'one.txt',
          contentType: 'text/plain',
        });
      expect(firstUpload.status).toBe(202);
      await waitForDocumentStatus(
        app,
        firstUpload.body.data.document.id as string,
        session.cookieHeader,
        ['ready'],
      );

      const secondUpload = await request(app)
        .post('/api/v1/documents')
        .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
        .set('Cookie', session.cookieHeader)
        .set(CSRF_HEADER_NAME, session.csrfToken)
        .attach('file', Buffer.from('Second doc', 'utf8'), {
          filename: 'two.txt',
          contentType: 'text/plain',
        });
      expect(secondUpload.status).toBe(403);
      expect(secondUpload.body.error.code).toBe('DOCUMENT_LIMIT_REACHED');
    } finally {
      env.MAX_DOCUMENTS_PER_WORKSPACE = originalLimit;
    }
  });

  it('retries a failed document and rejects retry when status is ready', async () => {
    const session = await createAuthenticatedWorkspace(app, {
      name: 'Retry Owner',
      email: 'retry@kenly.test',
      workspaceName: 'Retry WS',
    });

    const uploadRes = await request(app)
      .post('/api/v1/documents')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .attach('file', Buffer.from('Retryable text document.', 'utf8'), {
        filename: 'retry.txt',
        contentType: 'text/plain',
      });
    const documentId = uploadRes.body.data.document.id as string;
    await waitForDocumentStatus(app, documentId, session.cookieHeader, ['ready']);

    const conflictRetry = await request(app)
      .post(`/api/v1/documents/${documentId}/retry`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken);
    expect(conflictRetry.status).toBe(409);

    await markDocumentFailed(documentId, session.workspaceId, 'Simulated failure');
    const docRecord = await findDocumentByIdInWorkspace(documentId, session.workspaceId, true);
    if (docRecord) {
      docRecord.sourceText = 'Retryable text document.';
      await docRecord.save();
    }

    const okRetry = await request(app)
      .post(`/api/v1/documents/${documentId}/retry`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken);
    expect(okRetry.status).toBe(202);

    const finalStatus = await waitForDocumentStatus(app, documentId, session.cookieHeader, [
      'ready',
    ]);
    expect(finalStatus).toBe('ready');
  });

  it('skips the global rate limiter for GET document polling requests', async () => {
    const testApp = express();
    testApp.use(createGlobalRateLimiter({ enforceInTest: true, maxRequests: 1 }));
    testApp.get('/api/v1/documents', (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const first = await request(testApp).get('/api/v1/documents');
    const second = await request(testApp).get('/api/v1/documents');
    const third = await request(testApp).get('/api/v1/documents');

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(200);
  });
});
