import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';
import { CHAT_DEFAULTS } from '../config/constants.js';

interface ConversationAttributes {
  workspaceId: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ConversationRecord = HydratedDocument<ConversationAttributes>;

const conversationSchema = new Schema<ConversationAttributes>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: CHAT_DEFAULTS.MAX_CONVERSATION_TITLE_LENGTH,
    },
  },
  {
    timestamps: true,
    collection: 'conversations',
  },
);

conversationSchema.index({ workspaceId: 1, updatedAt: -1 });

export const ConversationModel = mongoose.model<ConversationAttributes>(
  'Conversation',
  conversationSchema,
);
