import { Types } from 'mongoose';
import type { UserRole } from '../config/constants.js';
import { UserModel, type UserDocument } from '../models/user.model.js';

export interface CreateUserInput {
  id: Types.ObjectId;
  email: string;
  passwordHash: string;
  name: string;
  workspaceId: Types.ObjectId;
  role: UserRole;
}

export async function createUser(input: CreateUserInput): Promise<UserDocument> {
  return UserModel.create({
    _id: input.id,
    email: input.email,
    passwordHash: input.passwordHash,
    name: input.name,
    workspaceId: input.workspaceId,
    role: input.role,
    emailVerified: false,
  });
}

export async function findUserByEmailWithPassword(email: string): Promise<UserDocument | null> {
  return UserModel.findOne({ email }).select('+passwordHash');
}

export async function findUserByEmail(email: string): Promise<UserDocument | null> {
  return UserModel.findOne({ email });
}

export async function findUserByIdInWorkspace(
  userId: string,
  workspaceId: string,
): Promise<UserDocument | null> {
  if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  return UserModel.findOne({ _id: userId, workspaceId });
}
