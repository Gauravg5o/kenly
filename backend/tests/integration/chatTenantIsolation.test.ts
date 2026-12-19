import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { CSRF_HEADER_NAME, PROXY_SECRET_HEADER_NAME } from '../../src/config/constants.js';
import { env } from '../../src/config/env.js';
import { atlasVectorSearchRepository } from '../../src/repositories/vectorSearch.repository.js';
import { createAuthenticatedWorkspace } from '../setup/authSession.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';

describe('Chat tenant isolation across workspaces', () => {
  const app = createApp();

  beforeAll(async () => {
    await startMemoryMongo();
  });

  beforeEach(async () => {
    await clearMemoryMongo();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          embedding: { values: new Array(env.EMBEDDING_DIMENSIONS).fill(0.1) },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    vi.spyOn(atlasVectorSearchRepository, 'searchWorkspaceChunks').mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await stopMemoryMongo();
  });

  it('prevents workspace A from listing, reading, appending to, or deleting workspace B conversations', async () => {
    const workspaceA = await createAuthenticatedWorkspace(app, {
      name: 'Owner A',
      email: 'chata@tenant.test',
      workspaceName: 'Chat WS A',
    });
    const workspaceB = await createAuthenticatedWorkspace(app, {
      name: 'Owner B',
      email: 'chatb@tenant.test',
      workspaceName: 'Chat WS B',
    });

    await request(app)
      .post('/api/v1/chat')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceB.cookieHeader)
      .set(CSRF_HEADER_NAME, workspaceB.csrfToken)
      .send({ message: 'Workspace B private question' });

    const listB = await request(app)
      .get('/api/v1/conversations')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceB.cookieHeader);
    expect(listB.body.data.conversations).toHaveLength(1);
    const convBId = listB.body.data.conversations[0].id as string;

    const listA = await request(app)
      .get('/api/v1/conversations')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceA.cookieHeader);
    expect(listA.status).toBe(200);
    expect(listA.body.data.conversations).toEqual([]);

    const getBAsA = await request(app)
      .get(`/api/v1/conversations/${convBId}/messages`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceA.cookieHeader);
    expect(getBAsA.status).toBe(404);

    const appendBAsA = await request(app)
      .post('/api/v1/chat')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceA.cookieHeader)
      .set(CSRF_HEADER_NAME, workspaceA.csrfToken)
      .send({ message: 'Hijack attempt', conversationId: convBId });
    expect(appendBAsA.status).toBe(404);

    const deleteBAsA = await request(app)
      .delete(`/api/v1/conversations/${convBId}`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceA.cookieHeader)
      .set(CSRF_HEADER_NAME, workspaceA.csrfToken);
    expect(deleteBAsA.status).toBe(404);

    const stillIntactB = await request(app)
      .get(`/api/v1/conversations/${convBId}/messages`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', workspaceB.cookieHeader);
    expect(stillIntactB.status).toBe(200);
    expect(stillIntactB.body.data.messages).toHaveLength(2);
  });
});
