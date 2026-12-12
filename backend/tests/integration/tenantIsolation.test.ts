import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { CSRF_HEADER_NAME, PROXY_SECRET_HEADER_NAME } from '../../src/config/constants.js';
import { env } from '../../src/config/env.js';
import { countChunksByDocumentInWorkspace } from '../../src/repositories/chunk.repository.js';
import { findDocumentByIdInWorkspace } from '../../src/repositories/document.repository.js';
import { atlasVectorSearchRepository } from '../../src/repositories/vectorSearch.repository.js';
import { createAuthenticatedWorkspace } from '../setup/authSession.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';

describe('Tenant isolation across workspaces', () => {
  const app = createApp();

  beforeAll(async () => {
    await startMemoryMongo();
  });

  beforeEach(async () => {
    await clearMemoryMongo();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { requests?: unknown[] };
      if (Array.isArray(body.requests)) {
        return new Response(
          JSON.stringify({
            embeddings: body.requests.map(() => ({
              values: new Array(env.EMBEDDING_DIMENSIONS).fill(0.2),
            })),
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          embedding: { values: new Array(env.EMBEDDING_DIMENSIONS).fill(0.2) },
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

  it('prevents workspace A from listing, reading, deleting, retrying, or searching workspace B documents', async () => {
    const workspaceA = await createAuthenticatedWorkspace(app, {
      name: 'Owner A',
      email: 'a@tenant.test',
      workspaceName: 'Workspace A',
    });
    const workspaceB = await createAuthenticatedWorkspace(app, {
      name: 'Owner B',
      email: 'b@tenant.test',
      workspaceName: 'Workspace B',
    });

    const uploadB = await request(app)
      .post('/api/v1/documents')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceB.cookieHeader)
      .set(CSRF_HEADER_NAME, workspaceB.csrfToken)
      .attach('file', Buffer.from('Confidential Workspace B salary policy.', 'utf8'), {
        filename: 'b-secret.txt',
        contentType: 'text/plain',
      });
    expect(uploadB.status).toBe(202);
    const docBId = uploadB.body.data.document.id as string;

    for (let i = 0; i < 30; i += 1) {
      const checkB = await findDocumentByIdInWorkspace(docBId, workspaceB.workspaceId);
      if (checkB?.status === 'ready') {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 40));
    }

    const listA = await request(app)
      .get('/api/v1/documents')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceA.cookieHeader);
    expect(listA.status).toBe(200);
    expect(listA.body.data.documents).toEqual([]);

    const getBAsA = await request(app)
      .get(`/api/v1/documents/${docBId}`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceA.cookieHeader);
    expect(getBAsA.status).toBe(404);

    const deleteBAsA = await request(app)
      .delete(`/api/v1/documents/${docBId}`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceA.cookieHeader)
      .set(CSRF_HEADER_NAME, workspaceA.csrfToken);
    expect(deleteBAsA.status).toBe(404);

    const retryBAsA = await request(app)
      .post(`/api/v1/documents/${docBId}/retry`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceA.cookieHeader)
      .set(CSRF_HEADER_NAME, workspaceA.csrfToken);
    expect(retryBAsA.status).toBe(404);

    // Fake vector repo simulates Atlas filtering by workspaceId and verifies workspaceA is passed.
    const searchSpy = vi
      .spyOn(atlasVectorSearchRepository, 'searchWorkspaceChunks')
      .mockImplementation(async ({ workspaceId }) => {
        if (workspaceId === workspaceB.workspaceId) {
          return [
            {
              chunkId: 'chunk-b',
              documentId: docBId,
              documentName: 'b-secret.txt',
              index: 0,
              text: 'Confidential Workspace B salary policy.',
              tokenCount: 6,
              score: 0.99,
            },
          ];
        }
        return [];
      });

    const searchAsA = await request(app)
      .post('/api/v1/retrieval/search')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceA.cookieHeader)
      .set(CSRF_HEADER_NAME, workspaceA.csrfToken)
      .send({ query: 'salary policy' });

    expect(searchAsA.status).toBe(200);
    expect(searchAsA.body.data.matches).toEqual([]);
    expect(searchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: workspaceA.workspaceId }),
    );

    expect(await findDocumentByIdInWorkspace(docBId, workspaceB.workspaceId)).not.toBeNull();
    expect(await countChunksByDocumentInWorkspace(docBId, workspaceB.workspaceId)).toBe(1);
  });
});
