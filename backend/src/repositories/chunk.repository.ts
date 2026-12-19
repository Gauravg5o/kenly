import { Types } from 'mongoose';
import { ChunkModel, type ChunkRecord } from '../models/chunk.model.js';

interface InsertChunkInput {
  workspaceId: string;
  documentId: string;
  index: number;
  text: string;
  tokenCount: number;
  embedding: number[];
}

export async function insertChunksForDocument(
  chunks: ReadonlyArray<InsertChunkInput>,
): Promise<ChunkRecord[]> {
  const documents = chunks.map((chunk) => ({
    workspaceId: new Types.ObjectId(chunk.workspaceId),
    documentId: new Types.ObjectId(chunk.documentId),
    index: chunk.index,
    text: chunk.text,
    tokenCount: chunk.tokenCount,
    embedding: chunk.embedding,
  }));
  return ChunkModel.insertMany(documents, { ordered: true });
}

export async function deleteChunksByDocumentInWorkspace(
  documentId: string,
  workspaceId: string,
): Promise<number> {
  if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(workspaceId)) {
    return 0;
  }
  const outcome = await ChunkModel.deleteMany({
    workspaceId: new Types.ObjectId(workspaceId),
    documentId: new Types.ObjectId(documentId),
  });
  return outcome.deletedCount;
}

export async function countChunksByDocumentInWorkspace(
  documentId: string,
  workspaceId: string,
): Promise<number> {
  if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(workspaceId)) {
    return 0;
  }
  return ChunkModel.countDocuments({
    workspaceId: new Types.ObjectId(workspaceId),
    documentId: new Types.ObjectId(documentId),
  });
}
