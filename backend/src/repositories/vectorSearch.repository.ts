import { type PipelineStage, Types } from 'mongoose';
import { RETRIEVAL } from '../config/constants.js';
import { ChunkModel } from '../models/chunk.model.js';
import type { RetrievedChunkMatch } from '../types/rag.types.js';

export interface VectorSearchParams {
  workspaceId: string;
  queryVector: number[];
  topK: number;
}

export interface VectorSearchRepository {
  searchWorkspaceChunks(params: VectorSearchParams): Promise<RetrievedChunkMatch[]>;
}

export function buildAtlasVectorSearchPipeline(params: VectorSearchParams): PipelineStage[] {
  const workspaceObjectId = new Types.ObjectId(params.workspaceId);

  return [
    {
      $vectorSearch: {
        index: RETRIEVAL.VECTOR_INDEX_NAME,
        path: RETRIEVAL.VECTOR_PATH,
        queryVector: params.queryVector,
        numCandidates: params.topK * RETRIEVAL.NUM_CANDIDATES_MULTIPLIER,
        limit: params.topK,
        filter: {
          workspaceId: workspaceObjectId,
        },
      },
    },
    {
      $lookup: {
        from: 'documents',
        localField: 'documentId',
        foreignField: '_id',
        as: 'sourceDocument',
      },
    },
    {
      $unwind: '$sourceDocument',
    },
    {
      $match: {
        'sourceDocument.workspaceId': workspaceObjectId,
        'sourceDocument.status': 'ready',
      },
    },
    {
      $project: {
        _id: 0,
        chunkId: { $toString: '$_id' },
        documentId: { $toString: '$documentId' },
        documentName: '$sourceDocument.name',
        index: 1,
        text: 1,
        tokenCount: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ];
}

export class AtlasVectorSearchRepository implements VectorSearchRepository {
  async searchWorkspaceChunks(params: VectorSearchParams): Promise<RetrievedChunkMatch[]> {
    if (!Types.ObjectId.isValid(params.workspaceId)) {
      return [];
    }
    return ChunkModel.aggregate<RetrievedChunkMatch>(buildAtlasVectorSearchPipeline(params));
  }
}

export const atlasVectorSearchRepository = new AtlasVectorSearchRepository();
