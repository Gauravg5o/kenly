'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, ApiRequestError, apiStreamRequest } from '@/lib/apiClient';
import { API_ENDPOINTS, AUTH_ROUTES, HTTP_STATUS_UNAUTHORIZED } from '@/lib/constants';
import { consumeChatSseStream } from '@/lib/sseStream';
import type { Citation, PublicConversation, PublicMessage } from '@/types/api';

interface UseChatResult {
  conversations: PublicConversation[];
  activeConversationId: string | null;
  messages: PublicMessage[];
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  isStreaming: boolean;
  errorMessage: string | null;
  selectConversation: (conversationId: string) => Promise<void>;
  startNewConversation: () => void;
  deleteConversation: (conversationId: string) => Promise<void>;
  sendMessage: (question: string) => Promise<void>;
  stopStreaming: () => void;
}

const STREAMING_ASSISTANT_ID = 'streaming-assistant';

export function useChat(): UseChatResult {
  const router = useRouter();
  const abortControllerRef = useRef<AbortController | null>(null);
  const [conversations, setConversations] = useState<PublicConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState<boolean>(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(false);
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRequestError = useCallback(
    (err: unknown, fallback: string): void => {
      if (err instanceof ApiRequestError && err.statusCode === HTTP_STATUS_UNAUTHORIZED) {
        router.replace(AUTH_ROUTES.LOGIN);
        return;
      }
      setErrorMessage(err instanceof Error ? err.message : fallback);
    },
    [router],
  );

  const loadConversations = useCallback(async (): Promise<void> => {
    try {
      const response = await apiRequest<{ conversations: PublicConversation[] }>(
        API_ENDPOINTS.CONVERSATIONS,
      );
      setConversations(response.conversations);
    } catch (err) {
      handleRequestError(err, 'Unable to load conversations');
    } finally {
      setIsLoadingConversations(false);
    }
  }, [handleRequestError]);

  useEffect(() => {
    void loadConversations();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadConversations]);

  const selectConversation = useCallback(
    async (conversationId: string): Promise<void> => {
      abortControllerRef.current?.abort();
      setActiveConversationId(conversationId);
      setIsLoadingMessages(true);
      setErrorMessage(null);
      try {
        const response = await apiRequest<{ messages: PublicMessage[] }>(
          `${API_ENDPOINTS.CONVERSATIONS}/${conversationId}/messages`,
        );
        setMessages(response.messages);
      } catch (err) {
        handleRequestError(err, 'Unable to load conversation messages');
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [handleRequestError],
  );

  const startNewConversation = useCallback((): void => {
    abortControllerRef.current?.abort();
    setActiveConversationId(null);
    setMessages([]);
    setErrorMessage(null);
  }, []);

  const deleteConversation = useCallback(
    async (conversationId: string): Promise<void> => {
      setErrorMessage(null);
      try {
        await apiRequest<{ deleted: boolean }>(`${API_ENDPOINTS.CONVERSATIONS}/${conversationId}`, {
          method: 'DELETE',
        });
        setConversations((prev) => prev.filter((conv) => conv.id !== conversationId));
        if (activeConversationId === conversationId) {
          setActiveConversationId(null);
          setMessages([]);
        }
      } catch (err) {
        handleRequestError(err, 'Unable to delete conversation');
      }
    },
    [activeConversationId, handleRequestError],
  );

  const stopStreaming = useCallback((): void => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
  }, []);

  const sendMessage = useCallback(
    async (question: string): Promise<void> => {
      const trimmed = question.trim();
      if (!trimmed || isStreaming) {
        return;
      }

      const nowIso = new Date().toISOString();
      const targetConversationId = activeConversationId;
      const optimisticUser: PublicMessage = {
        id: `user-${Date.now()}`,
        workspaceId: '',
        conversationId: targetConversationId ?? '',
        role: 'user',
        content: trimmed,
        citations: [],
        createdAt: nowIso,
      };
      const optimisticAssistant: PublicMessage = {
        id: STREAMING_ASSISTANT_ID,
        workspaceId: '',
        conversationId: targetConversationId ?? '',
        role: 'assistant',
        content: '',
        citations: [],
        createdAt: nowIso,
      };

      setErrorMessage(null);
      setIsStreaming(true);
      setMessages((prev) => [...prev, optimisticUser, optimisticAssistant]);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const response = await apiStreamRequest(API_ENDPOINTS.CHAT, {
          method: 'POST',
          body: JSON.stringify({
            message: trimmed,
            ...(targetConversationId ? { conversationId: targetConversationId } : {}),
          }),
          signal: controller.signal,
        });

        if (!response.body) {
          throw new Error('Chat stream returned an empty response body');
        }

        await consumeChatSseStream(response.body, {
          onConversation: (conversation) => {
            setActiveConversationId(conversation.id);
            setConversations((prev) => [
              conversation,
              ...prev.filter((item) => item.id !== conversation.id),
            ]);
          },
          onToken: (delta) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === STREAMING_ASSISTANT_ID
                  ? { ...msg, content: `${msg.content}${delta}` }
                  : msg,
              ),
            );
          },
          onCitations: (citations: Citation[]) => {
            setMessages((prev) =>
              prev.map((msg) => (msg.id === STREAMING_ASSISTANT_ID ? { ...msg, citations } : msg)),
            );
          },
          onError: (streamError) => {
            setErrorMessage(streamError);
          },
        });
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          handleRequestError(err, 'Failed to stream chat response');
        }
      } finally {
        abortControllerRef.current = null;
        setIsStreaming(false);
      }
    },
    [activeConversationId, handleRequestError, isStreaming],
  );

  return {
    conversations,
    activeConversationId,
    messages,
    isLoadingConversations,
    isLoadingMessages,
    isStreaming,
    errorMessage,
    selectConversation,
    startNewConversation,
    deleteConversation,
    sendMessage,
    stopStreaming,
  };
}
