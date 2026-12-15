import { env } from '../config/env.js';
import type { ChatGenerationParams } from '../types/chat.types.js';
import { GeminiChatProvider } from './geminiChat.provider.js';

export interface ChatProvider {
  streamReply(params: ChatGenerationParams): AsyncIterable<string>;
}

let cachedChatProvider: ChatProvider | null = null;

export function getChatProvider(): ChatProvider {
  if (cachedChatProvider) {
    return cachedChatProvider;
  }

  cachedChatProvider = new GeminiChatProvider({
    apiKey: env.GEMINI_API_KEY,
    model: env.CHAT_MODEL,
  });
  return cachedChatProvider;
}
