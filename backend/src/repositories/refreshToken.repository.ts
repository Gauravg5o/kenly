import { Types } from 'mongoose';
import { RefreshTokenModel, type RefreshTokenDocument } from '../models/refreshToken.model.js';

export interface CreateRefreshTokenInput {
  userId: Types.ObjectId;
  workspaceId: Types.ObjectId;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
}

export async function createRefreshTokenRecord(
  input: CreateRefreshTokenInput,
): Promise<RefreshTokenDocument> {
  return RefreshTokenModel.create({
    userId: input.userId,
    workspaceId: input.workspaceId,
    tokenHash: input.tokenHash,
    familyId: input.familyId,
    expiresAt: input.expiresAt,
    revokedAt: null,
  });
}

export async function findRefreshTokenByHash(
  tokenHash: string,
): Promise<RefreshTokenDocument | null> {
  return RefreshTokenModel.findOne({ tokenHash });
}

export async function revokeRefreshTokenByHash(tokenHash: string, revokedAt: Date): Promise<void> {
  await RefreshTokenModel.updateOne({ tokenHash, revokedAt: null }, { $set: { revokedAt } });
}

export async function revokeRefreshTokenFamily(
  familyId: string,
  workspaceId: Types.ObjectId,
  revokedAt: Date,
): Promise<void> {
  await RefreshTokenModel.updateMany(
    { familyId, workspaceId, revokedAt: null },
    { $set: { revokedAt } },
  );
}
