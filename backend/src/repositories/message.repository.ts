import { Types } from 'mongoose';
import type { MessageRole } from '../config/constants.js';
import { MessageModel, type MessageRecord } from '../models/message.model.js';
import type { CitationDto } from '../types/chat.types.js';

interface CreateMessageInput {
  workspaceId: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  citations?: CitationDto[];
}

export async function createMessage(input: CreateMessageInput): Promise<MessageRecord> {
  return MessageModel.create({
    workspaceId: new Types.ObjectId(input.workspaceId),
    conversationId: new Types.ObjectId(input.conversationId),
    role: input.role,
    content: input.content,
    citations: input.citations ?? [],
  });
}

export async function listMessagesByConversationInWorkspace(
  conversationId: string,
  workspaceId: string,
): Promise<MessageRecord[]> {
  if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(workspaceId)) {
    return [];
  }
  return MessageModel.find({
    workspaceId: new Types.ObjectId(workspaceId),
    conversationId: new Types.ObjectId(conversationId),
  }).sort({ createdAt: 1 });
}

export async function listRecentMessagesInWorkspace(
  conversationId: string,
  workspaceId: string,
  limit: number,
): Promise<MessageRecord[]> {
  if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(workspaceId)) {
    return [];
  }
  const records = await MessageModel.find({
    workspaceId: new Types.ObjectId(workspaceId),
    conversationId: new Types.ObjectId(conversationId),
  })
    .sort({ createdAt: -1 })
    .limit(limit);
  return records.reverse();
}

export async function deleteMessagesByConversationInWorkspace(
  conversationId: string,
  workspaceId: string,
): Promise<number> {
  if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(workspaceId)) {
    return 0;
  }
  const outcome = await MessageModel.deleteMany({
    workspaceId: new Types.ObjectId(workspaceId),
    conversationId: new Types.ObjectId(conversationId),
  });
  return outcome.deletedCount;
}
