import { Types } from 'mongoose';
import { ConversationModel, type ConversationRecord } from '../models/conversation.model.js';

interface CreateConversationInput {
  workspaceId: string;
  userId: string;
  title: string;
}

export async function createConversation(
  input: CreateConversationInput,
): Promise<ConversationRecord> {
  return ConversationModel.create({
    workspaceId: new Types.ObjectId(input.workspaceId),
    userId: new Types.ObjectId(input.userId),
    title: input.title,
  });
}

export async function listConversationsInWorkspace(
  workspaceId: string,
): Promise<ConversationRecord[]> {
  if (!Types.ObjectId.isValid(workspaceId)) {
    return [];
  }
  return ConversationModel.find({ workspaceId: new Types.ObjectId(workspaceId) }).sort({
    updatedAt: -1,
  });
}

export async function findConversationByIdInWorkspace(
  conversationId: string,
  workspaceId: string,
): Promise<ConversationRecord | null> {
  if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  return ConversationModel.findOne({
    _id: new Types.ObjectId(conversationId),
    workspaceId: new Types.ObjectId(workspaceId),
  });
}

export async function touchConversationInWorkspace(
  conversationId: string,
  workspaceId: string,
): Promise<void> {
  if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(workspaceId)) {
    return;
  }
  await ConversationModel.updateOne(
    {
      _id: new Types.ObjectId(conversationId),
      workspaceId: new Types.ObjectId(workspaceId),
    },
    { $set: { updatedAt: new Date() } },
  );
}

export async function deleteConversationInWorkspace(
  conversationId: string,
  workspaceId: string,
): Promise<ConversationRecord | null> {
  if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  return ConversationModel.findOneAndDelete({
    _id: new Types.ObjectId(conversationId),
    workspaceId: new Types.ObjectId(workspaceId),
  });
}
