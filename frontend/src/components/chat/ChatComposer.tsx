'use client';

import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';

interface ChatComposerProps {
  isStreaming: boolean;
  onSend: (message: string) => Promise<void>;
  onStop: () => void;
}

export function ChatComposer({ isStreaming, onSend, onStop }: ChatComposerProps): ReactElement {
  const [draft, setDraft] = useState<string>('');

  function handleDraftChange(event: ChangeEvent<HTMLTextAreaElement>): void {
    setDraft(event.target.value);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isStreaming) {
      return;
    }
    setDraft('');
    void onSend(trimmed);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 border-t border-border pt-4">
      <label htmlFor="chat-question" className="text-xs font-medium text-ink-muted">
        Question
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <textarea
          id="chat-question"
          name="message"
          rows={2}
          value={draft}
          onChange={handleDraftChange}
          placeholder="Ask a question about your uploaded documents..."
          disabled={isStreaming}
          className="flex-1 resize-none rounded-input border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
        <div className="flex items-center gap-2">
          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="rounded-input border border-danger-border bg-danger-bg px-4 py-2 text-sm font-medium text-danger hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-danger/20"
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={draft.trim().length === 0}
              className="rounded-input bg-brand px-4 py-2 text-sm font-medium text-brand-ink hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Send
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
