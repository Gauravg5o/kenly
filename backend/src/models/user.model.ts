import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';
import {
  NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
  USER_ROLES,
  type UserRole,
} from '../config/constants.js';

export interface UserAttributes {
  email: string;
  passwordHash: string;
  name: string;
  workspaceId: Types.ObjectId;
  role: UserRole;
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<UserAttributes>;

const userSchema = new Schema<UserAttributes>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: NAME_MIN_LENGTH,
      maxlength: NAME_MAX_LENGTH,
    },
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'owner',
      required: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'users',
  },
);

export const UserModel = mongoose.model<UserAttributes>('User', userSchema);
