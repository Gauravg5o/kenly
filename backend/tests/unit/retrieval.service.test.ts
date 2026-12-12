import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { BadRequestError } from '../../src/errors/AppError.js';
import {
  buildAtlasVectorSearchPipeline,
  type VectorSearchRepository,
} from '../../src/repositories/vectorSearch.repository.js';
import type { EmbeddingProvider } from '../../src/services/embeddingProvider.js';
import { retrieveRelevantChunks } from '../../src/services/retrieval.service.js';

describe('Retrieval service and Atlas vector pipeline', () => {
  it('embeds the query and queries the vector repository scoped by workspaceId', async () => {
    const workspaceId = new Types.ObjectId().toString();
    const fakeEmbeddingProvider: EmbeddingProvider = {
      embedDocuments: vi.fn(async () => []),
      embedQuery: vi.fn(async () => [0.1, 0.2, 0.3]),
    };

    const fakeVectorRepo: VectorSearchRepository = {
      searchWorkspaceChunks: vi.fn(async () => [
        {
          chunkId: 'chunk-1',
          documentId: 'doc-1',
          documentName: 'faq.pdf',
          index: 0,
          text: 'Kenly uses MongoDB Atlas Vector Search.',
          tokenCount: 8,
          score: 0.94,
        },
      ]),
    };

    const searchResult = await retrieveRelevantChunks(
      { workspaceId, query: '  vector search  ', topK: 3 },
      { embeddingProvider: fakeEmbeddingProvider, vectorSearchRepository: fakeVectorRepo },
    );

    expect(fakeEmbeddingProvider.embedQuery).toHaveBeenCalledWith('vector search');
    expect(fakeVectorRepo.searchWorkspaceChunks).toHaveBeenCalledWith({
      workspaceId,
      queryVector: [0.1, 0.2, 0.3],
      topK: 3,
    });
    expect(searchResult.matches).toHaveLength(1);
    expect(searchResult.matches[0]?.documentName).toBe('faq.pdf');
  });

  it('rejects an empty search query', async () => {
    await expect(
      retrieveRelevantChunks({
        workspaceId: new Types.ObjectId().toString(),
        query: '   ',
      }),
    ).rejects.toThrow(BadRequestError);
  });

  it('converts workspaceId to a Mongoose ObjectId inside the $vectorSearch filter', () => {
    const workspaceId = new Types.ObjectId().toString();
    const pipeline = buildAtlasVectorSearchPipeline({
      workspaceId,
      queryVector: [0.25, 0.75],
      topK: 5,
    });

    const vectorStage = pipeline[0] as {
      $vectorSearch: {
        index: string;
        path: string;
        limit: number;
        numCandidates: number;
        filter: { workspaceId: unknown };
      };
    };

    expect(vectorStage.$vectorSearch.index).toBe('chunks_vector_index');
    expect(vectorStage.$vectorSearch.filter.workspaceId).toBeInstanceOf(Types.ObjectId);
    expect(String(vectorStage.$vectorSearch.filter.workspaceId)).toBe(workspaceId);
  });
});
