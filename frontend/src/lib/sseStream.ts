import type { Citation, PublicConversation } from '@/types/api';

export interface SseHandlers {
  onConversation: (conversation: PublicConversation) => void;
  onToken: (delta: string) => void;
  onCitations: (citations: Citation[]) => void;
  onError: (message: string) => void;
}

function dispatchSseBlock(rawBlock: string, handlers: SseHandlers): void {
  const lines = rawBlock.split(/\r?\n/);
  let eventName = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('event:')) {
      eventName = line.slice('event:'.length).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trim());
    }
  }

  if (dataLines.length === 0) {
    return;
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
  } catch {
    return;
  }

  if (eventName === 'conversation' && parsed.conversation) {
    handlers.onConversation(parsed.conversation as PublicConversation);
  } else if (eventName === 'token' && typeof parsed.delta === 'string') {
    handlers.onToken(parsed.delta);
  } else if (eventName === 'citations' && Array.isArray(parsed.citations)) {
    handlers.onCitations(parsed.citations as Citation[]);
  } else if (eventName === 'error' && typeof parsed.message === 'string') {
    handlers.onError(parsed.message);
  }
}

export async function consumeChatSseStream(
  body: ReadableStream<Uint8Array>,
  handlers: SseHandlers,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        if (block.trim().length > 0) {
          dispatchSseBlock(block, handlers);
        }
      }
    }
    if (buffer.trim().length > 0) {
      dispatchSseBlock(buffer, handlers);
    }
  } finally {
    reader.releaseLock();
  }
}
