'use client';

import type { ReactElement } from 'react';
import Link from 'next/link';
import { ErrorBanner } from '@/components/auth/ErrorBanner';
import { ChatComposer } from '@/components/chat/ChatComposer';
import { ChatMessageList } from '@/components/chat/ChatMessageList';
import { ConversationSidebar } from '@/components/chat/ConversationSidebar';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useChat } from '@/hooks/useChat';
import { AUTH_ROUTES } from '@/lib/constants';

export default function ChatPage(): ReactElement {
  const { session, isLoading: sessionLoading, logout } = useAuthSession();
  const {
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
  } = useChat();

  function handleLogoutClick(): void {
    void logout();
  }

  if (sessionLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-page">
        <p className="text-sm text-ink-muted">Loading workspace session...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-canvas px-page py-8">
      <div className="mx-auto flex min-h-[82vh] max-w-5xl flex-col gap-6 rounded-card border border-border bg-surface p-6 shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">
              {session ? session.workspace.name : 'Workspace'}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-ink">Chat</h1>
          </div>
          <nav className="flex items-center gap-3">
            <Link
              href={AUTH_ROUTES.DOCUMENTS}
              className="rounded-input border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              Documents
            </Link>
            <Link
              href={AUTH_ROUTES.DASHBOARD}
              className="rounded-input border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              Overview
            </Link>
            <button
              type="button"
              onClick={handleLogoutClick}
              className="rounded-input border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              Sign out
            </button>
          </nav>
        </header>

        <ErrorBanner message={errorMessage} />

        <div className="flex flex-1 flex-col gap-6 lg:flex-row">
          <ConversationSidebar
            conversations={conversations}
            activeConversationId={activeConversationId}
            isLoading={isLoadingConversations}
            onSelect={selectConversation}
            onNewChat={startNewConversation}
            onDelete={deleteConversation}
          />
          <section className="flex flex-1 flex-col justify-between gap-4">
            <ChatMessageList
              messages={messages}
              isLoading={isLoadingMessages}
              isStreaming={isStreaming}
            />
            <ChatComposer isStreaming={isStreaming} onSend={sendMessage} onStop={stopStreaming} />
          </section>
        </div>
      </div>
    </main>
  );
}
