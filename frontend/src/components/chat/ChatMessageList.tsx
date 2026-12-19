import type { ReactElement } from 'react';
import type { PublicMessage } from '@/types/api';
import { CitationList } from './CitationList';

interface ChatMessageListProps {
  messages: ReadonlyArray<PublicMessage>;
  isLoading: boolean;
  isStreaming: boolean;
}

export function ChatMessageList({
  messages,
  isLoading,
  isStreaming,
}: ChatMessageListProps): ReactElement {
  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <p className="text-sm text-ink-muted">Loading conversation history...</p>
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-card border border-border bg-surface-muted p-8 text-center">
        <p className="text-sm font-medium text-ink">Ask your workspace knowledge base</p>
        <p className="mt-1 text-xs text-ink-muted">
          Answers are grounded strictly in your indexed documents with source citations.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-1 flex-col gap-4 overflow-y-auto pr-1" aria-live="polite">
      {messages.map((message, idx) => {
        const isUser = message.role === 'user';
        const showStreamingCursor = isStreaming && idx === messages.length - 1 && !isUser;
        return (
          <li
            key={message.id}
            className={`rounded-card border p-4 ${
              isUser
                ? 'ml-auto max-w-2xl border-brand/20 bg-surface-muted'
                : 'mr-auto w-full max-w-3xl border-border bg-surface'
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {isUser ? 'You' : 'Kenly'}
            </p>
            <p className="mt-1.5 whitespace-pre-wrap text-sm text-ink">
              {message.content || (showStreamingCursor ? 'Searching workspace documents...' : '')}
            </p>
            {!isUser && <CitationList citations={message.citations} />}
          </li>
        );
      })}
    </ul>
  );
}
