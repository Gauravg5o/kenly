import { env } from '../config/env.js';
import { GeminiEmbeddingProvider } from './geminiEmbedding.provider.js';

export interface EmbeddingProvider {
  embedDocuments(texts: ReadonlyArray<string>): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}

let cachedProvider: EmbeddingProvider | null = null;

export function getEmbeddingProvider(): EmbeddingProvider {
  if (cachedProvider) {
    return cachedProvider;
  }

  cachedProvider = new GeminiEmbeddingProvider({
    apiKey: env.GEMINI_API_KEY,
    model: env.EMBEDDING_MODEL,
    dimensions: env.EMBEDDING_DIMENSIONS,
  });
  return cachedProvider;
}
