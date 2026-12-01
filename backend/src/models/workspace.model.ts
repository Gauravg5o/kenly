import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';
import {
  NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
  WORKSPACE_PLANS,
  type WorkspacePlan,
} from '../config/constants.js';

export interface WorkspaceAttributes {
  name: string;
  slug: string;
  ownerId: Types.ObjectId;
  plan: WorkspacePlan;
  createdAt: Date;
  updatedAt: Date;
}

export type WorkspaceDocument = HydratedDocument<WorkspaceAttributes>;

const workspaceSchema = new Schema<WorkspaceAttributes>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: NAME_MIN_LENGTH,
      maxlength: NAME_MAX_LENGTH,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    plan: {
      type: String,
      enum: WORKSPACE_PLANS,
      default: 'free',
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'workspaces',
  },
);

export const WorkspaceModel = mongoose.model<WorkspaceAttributes>('Workspace', workspaceSchema);
