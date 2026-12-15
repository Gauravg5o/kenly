import { CHAT_DEFAULTS } from '../config/constants.js';
import { NotFoundError } from '../errors/AppError.js';
import type { ConversationRecord } from '../models/conversation.model.js';
import {
  createConversation,
  findConversationByIdInWorkspace,
  touchConversationInWorkspace,
} from '../repositories/conversation.repository.js';
import {
  createMessage,
  listRecentMessagesInWorkspace,
} from '../repositories/message.repository.js';
import type { VectorSearchRepository } from '../repositories/vectorSearch.repository.js';
import type {
  ChatTurnInput,
  CitationDto,
  PublicConversationDto,
  PublicMessageDto,
} from '../types/chat.types.js';
import { type ChatProvider, getChatProvider } from './chatProvider.js';
import { toPublicConversationDto, toPublicMessageDto } from './conversation.service.js';
import type { EmbeddingProvider } from './embeddingProvider.js';
import { buildCitationsFromMatches, buildGroundedChatPrompt } from './promptBuilder.service.js';
import { retrieveRelevantChunks } from './retrieval.service.js';

interface StreamChatParams {
  workspaceId: string;
  userId: string;
  message: string;
  conversationId?: string | undefined;
  signal?: AbortSignal | undefined;
}

interface StreamChatCallbacks {
  onConversation: (conversation: PublicConversationDto) => void;
  onToken: (delta: string) => void;
  onCitations: (citations: CitationDto[]) => void;
}

interface StreamChatDeps {
  chatProvider?: ChatProvider;
  embeddingProvider?: EmbeddingProvider;
  vectorSearchRepository?: VectorSearchRepository;
}

export interface StreamChatResult {
  conversation: PublicConversationDto;
  assistantMessage: PublicMessageDto | null;
}

function deriveConversationTitle(firstMessage: string): string {
  const trimmed = firstMessage.trim().replace(/\s+/g, ' ');
  return trimmed.slice(0, CHAT_DEFAULTS.MAX_CONVERSATION_TITLE_LENGTH);
}

async function resolveTargetConversation(
  workspaceId: string,
  userId: string,
  message: string,
  conversationId?: string,
): Promise<ConversationRecord> {
  if (!conversationId) {
    return createConversation({
      workspaceId,
      userId,
      title: deriveConversationTitle(message),
    });
  }
  const existing = await findConversationByIdInWorkspace(conversationId, workspaceId);
  if (!existing) {
    throw new NotFoundError('Conversation not found');
  }
  return existing;
}

async function generateAssistantReply(
  params: {
    question: string;
    history: ReadonlyArray<ChatTurnInput>;
    workspaceId: string;
    signal?: AbortSignal | undefined;
  },
  callbacks: StreamChatCallbacks,
  deps: StreamChatDeps,
): Promise<{ content: string; citations: CitationDto[] }> {
  const retrieval = await retrieveRelevantChunks(
    { workspaceId: params.workspaceId, query: params.question },
    {
      ...(deps.embeddingProvider ? { embeddingProvider: deps.embeddingProvider } : {}),
      ...(deps.vectorSearchRepository
        ? { vectorSearchRepository: deps.vectorSearchRepository }
        : {}),
    },
  );

  if (retrieval.matches.length === 0) {
    const fallback = CHAT_DEFAULTS.INSUFFICIENT_CONTEXT_MESSAGE;
    callbacks.onToken(fallback);
    callbacks.onCitations([]);
    return { content: fallback, citations: [] };
  }

  const prompt = buildGroundedChatPrompt({
    question: params.question,
    history: params.history,
    matches: retrieval.matches,
  });
  const chatProvider = deps.chatProvider ?? getChatProvider();
  let accumulated = '';

  for await (const delta of chatProvider.streamReply({ ...prompt, signal: params.signal })) {
    if (params.signal?.aborted) {
      break;
    }
    accumulated += delta;
    callbacks.onToken(delta);
  }

  const citations = buildCitationsFromMatches(retrieval.matches);
  if (!params.signal?.aborted) {
    callbacks.onCitations(citations);
  }
  return { content: accumulated, citations };
}

export async function streamWorkspaceChat(
  params: StreamChatParams,
  callbacks: StreamChatCallbacks,
  deps: StreamChatDeps = {},
): Promise<StreamChatResult> {
  const normalizedMessage = params.message.trim();
  const conversation = await resolveTargetConversation(
    params.workspaceId,
    params.userId,
    normalizedMessage,
    params.conversationId,
  );
  const conversationId = conversation._id.toString();

  const recentRecords = await listRecentMessagesInWorkspace(
    conversationId,
    params.workspaceId,
    CHAT_DEFAULTS.MAX_HISTORY_MESSAGES,
  );
  const history: ChatTurnInput[] = recentRecords.map((record) => ({
    role: record.role,
    content: record.content,
  }));

  await createMessage({
    workspaceId: params.workspaceId,
    conversationId,
    role: 'user',
    content: normalizedMessage,
  });
  await touchConversationInWorkspace(conversationId, params.workspaceId);

  const conversationDto = toPublicConversationDto(conversation);
  callbacks.onConversation(conversationDto);

  const reply = await generateAssistantReply(
    {
      question: normalizedMessage,
      history,
      workspaceId: params.workspaceId,
      signal: params.signal,
    },
    callbacks,
    deps,
  );

  if (reply.content.trim().length === 0) {
    return { conversation: conversationDto, assistantMessage: null };
  }

  const savedAssistant = await createMessage({
    workspaceId: params.workspaceId,
    conversationId,
    role: 'assistant',
    content: reply.content,
    citations: reply.citations,
  });
  await touchConversationInWorkspace(conversationId, params.workspaceId);

  return {
    conversation: conversationDto,
    assistantMessage: toPublicMessageDto(savedAssistant),
  };
}
