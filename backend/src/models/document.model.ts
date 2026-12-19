import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';
import {
  DOCUMENT_MIME_TYPES,
  DOCUMENT_STATUSES,
  type DocumentMimeType,
  type DocumentStatus,
} from '../config/constants.js';

interface DocumentAttributes {
  workspaceId: Types.ObjectId;
  uploadedBy: Types.ObjectId;
  name: string;
  mimeType: DocumentMimeType;
  sizeBytes: number;
  status: DocumentStatus;
  errorMessage: string | null;
  chunkCount: number;
  sourceText?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type DocumentRecord = HydratedDocument<DocumentAttributes>;

const documentSchema = new Schema<DocumentAttributes>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      enum: DOCUMENT_MIME_TYPES,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: DOCUMENT_STATUSES,
      default: 'pending',
      required: true,
      index: true,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    chunkCount: {
      type: Number,
      default: 0,
      required: true,
      min: 0,
    },
    sourceText: {
      type: String,
      select: false,
    },
  },
  {
    timestamps: true,
    collection: 'documents',
  },
);

documentSchema.index({ workspaceId: 1, createdAt: -1 });

export const DocumentModel = mongoose.model<DocumentAttributes>('Document', documentSchema);
