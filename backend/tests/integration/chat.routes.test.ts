import express from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { CSRF_HEADER_NAME, PROXY_SECRET_HEADER_NAME } from '../../src/config/constants.js';
import { env } from '../../src/config/env.js';
import { errorMiddleware } from '../../src/middleware/error.middleware.js';
import { createChatRateLimiter } from '../../src/middleware/security.middleware.js';
import { atlasVectorSearchRepository } from '../../src/repositories/vectorSearch.repository.js';
import { createAuthenticatedWorkspace } from '../setup/authSession.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';

function createGeminiSseStream(chunks: ReadonlyArray<string>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const text of chunks) {
        const line = `data: ${JSON.stringify({
          candidates: [{ content: { parts: [{ text }] } }],
        })}\n\n`;
        controller.enqueue(encoder.encode(line));
      }
      controller.close();
    },
  });
}

describe('Chat and conversation routes', () => {
  const app = createApp();

  beforeAll(async () => {
    await startMemoryMongo();
  });

  beforeEach(async () => {
    await clearMemoryMongo();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes(':streamGenerateContent')) {
        return new Response(createGeminiSseStream(['Kenly supports ', 'PDF and TXT uploads.']), {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        });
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

  it('streams SSE events, saves conversation history, and deletes conversations cleanly', async () => {
    const session = await createAuthenticatedWorkspace(app, {
      name: 'Chat User',
      email: 'chat@kenly.test',
      workspaceName: 'Chat WS',
    });

    vi.spyOn(atlasVectorSearchRepository, 'searchWorkspaceChunks').mockResolvedValue([
      {
        chunkId: 'c1',
        documentId: 'doc-1',
        documentName: 'overview.txt',
        index: 0,
        text: 'Kenly supports PDF and TXT uploads.',
        tokenCount: 7,
        score: 0.92,
      },
    ]);

    const chatRes = await request(app)
      .post('/api/v1/chat')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .send({ message: 'Which file formats are supported?' });

    expect(chatRes.status).toBe(200);
    expect(chatRes.headers['content-type']).toContain('text/event-stream');
    expect(chatRes.text).toContain('event: conversation');
    expect(chatRes.text).toContain('event: token');
    expect(chatRes.text).toContain('Kenly supports ');
    expect(chatRes.text).toContain('event: citations');
    expect(chatRes.text).toContain('overview.txt');
    expect(chatRes.text).toContain('event: done');

    const listRes = await request(app)
      .get('/api/v1/conversations')
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.conversations).toHaveLength(1);
    const conversationId = listRes.body.data.conversations[0].id as string;

    const messagesRes = await request(app)
      .get(`/api/v1/conversations/${conversationId}/messages`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader);
    expect(messagesRes.status).toBe(200);
    expect(messagesRes.body.data.messages).toHaveLength(2);
    expect(messagesRes.body.data.messages[1].content).toBe('Kenly supports PDF and TXT uploads.');

    const deleteRes = await request(app)
      .delete(`/api/v1/conversations/${conversationId}`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader)
      .set(CSRF_HEADER_NAME, session.csrfToken);
    expect(deleteRes.status).toBe(200);

    const afterDeleteRes = await request(app)
      .get(`/api/v1/conversations/${conversationId}/messages`)
      .set(PROXY_SECRET_HEADER_NAME, env.PROXY_SHARED_SECRET)
      .set('Cookie', session.cookieHeader);
    expect(afterDeleteRes.status).toBe(404);
  });

  it('enforces dedicated rate limiting on chat requests', async () => {
    const testApp = express();
    testApp.use(createChatRateLimiter({ enforceInTest: true, maxRequests: 2 }));
    testApp.post('/api/v1/chat', (_req, res) => {
      res.status(200).json({ ok: true });
    });
    testApp.use(errorMiddleware);

    expect((await request(testApp).post('/api/v1/chat')).status).toBe(200);
    expect((await request(testApp).post('/api/v1/chat')).status).toBe(200);
    const throttled = await request(testApp).post('/api/v1/chat');
    expect(throttled.status).toBe(429);
    expect(throttled.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
