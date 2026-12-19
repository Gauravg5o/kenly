import type { ReactElement } from 'react';
import type { PublicConversation } from '@/types/api';

interface ConversationSidebarProps {
  conversations: ReadonlyArray<PublicConversation>;
  activeConversationId: string | null;
  isLoading: boolean;
  onSelect: (conversationId: string) => Promise<void>;
  onNewChat: () => void;
  onDelete: (conversationId: string) => Promise<void>;
}

export function ConversationSidebar({
  conversations,
  activeConversationId,
  isLoading,
  onSelect,
  onNewChat,
  onDelete,
}: ConversationSidebarProps): ReactElement {
  return (
    <aside className="flex w-full flex-col gap-3 border-b border-border pb-4 lg:w-64 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
      <button
        type="button"
        onClick={onNewChat}
        className="rounded-input bg-brand px-3 py-2 text-sm font-medium text-brand-ink hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand/30"
      >
        New conversation
      </button>

      {isLoading ? (
        <p className="text-xs text-ink-muted">Loading conversations...</p>
      ) : conversations.length === 0 ? (
        <p className="text-xs text-ink-muted">No conversations yet.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {conversations.map((conversation) => {
            const isActive = conversation.id === activeConversationId;
            return (
              <li key={conversation.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void onSelect(conversation.id);
                  }}
                  className={`min-w-0 flex-1 truncate rounded-input px-3 py-2 text-left text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand/20 ${
                    isActive
                      ? 'bg-surface-muted text-ink'
                      : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  {conversation.title}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${conversation.title}`}
                  onClick={() => {
                    void onDelete(conversation.id);
                  }}
                  className="rounded-input px-2 py-1 text-xs text-danger hover:bg-danger-bg focus:outline-none focus:ring-2 focus:ring-danger/20"
                >
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
