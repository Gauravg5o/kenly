import { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAT_DEFAULTS } from '../../src/config/constants.js';
import { listMessagesByConversationInWorkspace } from '../../src/repositories/message.repository.js';
import type { VectorSearchRepository } from '../../src/repositories/vectorSearch.repository.js';
import { streamWorkspaceChat } from '../../src/services/chat.service.js';
import type { ChatProvider } from '../../src/services/chatProvider.js';
import type { EmbeddingProvider } from '../../src/services/embeddingProvider.js';
import type { CitationDto } from '../../src/types/chat.types.js';
import { clearMemoryMongo, startMemoryMongo, stopMemoryMongo } from '../setup/memoryMongo.js';

describe('Chat service', () => {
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

  it('streams tokens, emits citations, and persists user and assistant messages', async () => {
    const fakeEmbedding: EmbeddingProvider = {
      embedDocuments: vi.fn(async () => []),
      embedQuery: vi.fn(async () => [0.2, 0.8]),
    };
    const fakeVectorRepo: VectorSearchRepository = {
      searchWorkspaceChunks: vi.fn(async () => [
        {
          chunkId: 'c1',
          documentId: 'doc-1',
          documentName: 'billing.txt',
          index: 1,
          text: 'Annual plans include a 14-day refund window.',
          tokenCount: 9,
          score: 0.95,
        },
      ]),
    };
    const fakeChatProvider: ChatProvider = {
      async *streamReply() {
        yield 'Annual plans ';
        yield 'have a 14-day refund window.';
      },
    };

    const tokens: string[] = [];
    let emittedCitations: CitationDto[] = [];

    const outcome = await streamWorkspaceChat(
      { workspaceId, userId, message: 'What is the refund window?' },
      {
        onConversation: () => {},
        onToken: (delta) => tokens.push(delta),
        onCitations: (citations) => {
          emittedCitations = citations;
        },
      },
      {
        chatProvider: fakeChatProvider,
        embeddingProvider: fakeEmbedding,
        vectorSearchRepository: fakeVectorRepo,
      },
    );

    expect(tokens.join('')).toBe('Annual plans have a 14-day refund window.');
    expect(emittedCitations).toEqual([
      { documentId: 'doc-1', documentName: 'billing.txt', chunkIndex: 1, score: 0.95 },
    ]);

    const savedMessages = await listMessagesByConversationInWorkspace(
      outcome.conversation.id,
      workspaceId,
    );
    expect(savedMessages).toHaveLength(2);
    expect(savedMessages[0]?.role).toBe('user');
    expect(savedMessages[1]?.role).toBe('assistant');
    expect(savedMessages[1]?.citations).toHaveLength(1);
  });

  it('returns an insufficient-context message without calling ChatProvider when no chunks match', async () => {
    const fakeEmbedding: EmbeddingProvider = {
      embedDocuments: vi.fn(async () => []),
      embedQuery: vi.fn(async () => [0.2, 0.8]),
    };
    const fakeVectorRepo: VectorSearchRepository = {
      searchWorkspaceChunks: vi.fn(async () => []),
    };
    const streamSpy = vi.fn();
    const fakeChatProvider: ChatProvider = {
      async *streamReply() {
        streamSpy();
        yield 'Should not be called';
      },
    };

    const tokens: string[] = [];
    await streamWorkspaceChat(
      { workspaceId, userId, message: 'Anything about Mars?' },
      {
        onConversation: () => {},
        onToken: (delta) => tokens.push(delta),
        onCitations: () => {},
      },
      {
        chatProvider: fakeChatProvider,
        embeddingProvider: fakeEmbedding,
        vectorSearchRepository: fakeVectorRepo,
      },
    );

    expect(streamSpy).not.toHaveBeenCalled();
    expect(tokens.join('')).toBe(CHAT_DEFAULTS.INSUFFICIENT_CONTEXT_MESSAGE);
  });
});
