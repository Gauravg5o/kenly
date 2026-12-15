import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';
import { MESSAGE_ROLES, type MessageRole } from '../config/constants.js';
import type { CitationDto } from '../types/chat.types.js';

interface MessageAttributes {
  workspaceId: Types.ObjectId;
  conversationId: Types.ObjectId;
  role: MessageRole;
  content: string;
  citations: CitationDto[];
  createdAt: Date;
  updatedAt: Date;
}

export type MessageRecord = HydratedDocument<MessageAttributes>;

const citationSchema = new Schema<CitationDto>(
  {
    documentId: { type: String, required: true },
    documentName: { type: String, required: true },
    chunkIndex: { type: Number, required: true, min: 0 },
    score: { type: Number, required: true },
  },
  { _id: false },
);

const messageSchema = new Schema<MessageAttributes>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: MESSAGE_ROLES,
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    citations: {
      type: [citationSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'messages',
  },
);

messageSchema.index({ workspaceId: 1, conversationId: 1, createdAt: 1 });

export const MessageModel = mongoose.model<MessageAttributes>('Message', messageSchema);
