import { RETRIEVAL } from '../config/constants.js';
import { BadRequestError } from '../errors/AppError.js';
import {
  atlasVectorSearchRepository,
  type VectorSearchRepository,
} from '../repositories/vectorSearch.repository.js';
import type { RetrievedChunkMatch } from '../types/rag.types.js';
import { type EmbeddingProvider, getEmbeddingProvider } from './embeddingProvider.js';

interface RetrieveChunksParams {
  workspaceId: string;
  query: string;
  topK?: number | undefined;
}

interface RetrieveChunksDeps {
  embeddingProvider?: EmbeddingProvider;
  vectorSearchRepository?: VectorSearchRepository;
}

export interface RetrievalSearchResult {
  query: string;
  matches: RetrievedChunkMatch[];
}

export async function retrieveRelevantChunks(
  params: RetrieveChunksParams,
  deps: RetrieveChunksDeps = {},
): Promise<RetrievalSearchResult> {
  const normalizedQuery = params.query.trim();
  if (normalizedQuery.length === 0) {
    throw new BadRequestError('Search query cannot be empty');
  }

  const effectiveTopK = Math.min(
    Math.max(params.topK ?? RETRIEVAL.DEFAULT_TOP_K, 1),
    RETRIEVAL.MAX_TOP_K,
  );
  const embeddingProvider = deps.embeddingProvider ?? getEmbeddingProvider();
  const vectorRepo = deps.vectorSearchRepository ?? atlasVectorSearchRepository;

  const queryVector = await embeddingProvider.embedQuery(normalizedQuery);
  const matches = await vectorRepo.searchWorkspaceChunks({
    workspaceId: params.workspaceId,
    queryVector,
    topK: effectiveTopK,
  });

  return {
    query: normalizedQuery,
    matches,
  };
}
