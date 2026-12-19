import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';

interface ChunkAttributes {
  workspaceId: Types.ObjectId;
  documentId: Types.ObjectId;
  index: number;
  text: string;
  tokenCount: number;
  embedding: number[];
  createdAt: Date;
  updatedAt: Date;
}

export type ChunkRecord = HydratedDocument<ChunkAttributes>;

const chunkSchema = new Schema<ChunkAttributes>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true,
    },
    index: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: true,
    },
    tokenCount: {
      type: Number,
      required: true,
      min: 1,
    },
    embedding: {
      type: [Number],
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'chunks',
  },
);

chunkSchema.index({ workspaceId: 1, documentId: 1, index: 1 }, { unique: true });

export const ChunkModel = mongoose.model<ChunkAttributes>('Chunk', chunkSchema);
