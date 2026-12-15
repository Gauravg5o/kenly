import { NotFoundError } from '../errors/AppError.js';
import type { ConversationRecord } from '../models/conversation.model.js';
import type { MessageRecord } from '../models/message.model.js';
import {
  deleteConversationInWorkspace,
  findConversationByIdInWorkspace,
  listConversationsInWorkspace,
} from '../repositories/conversation.repository.js';
import {
  deleteMessagesByConversationInWorkspace,
  listMessagesByConversationInWorkspace,
} from '../repositories/message.repository.js';
import type { PublicConversationDto, PublicMessageDto } from '../types/chat.types.js';

export function toPublicConversationDto(conversation: ConversationRecord): PublicConversationDto {
  return {
    id: conversation._id.toString(),
    workspaceId: conversation.workspaceId.toString(),
    userId: conversation.userId.toString(),
    title: conversation.title,
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

export function toPublicMessageDto(message: MessageRecord): PublicMessageDto {
  return {
    id: message._id.toString(),
    workspaceId: message.workspaceId.toString(),
    conversationId: message.conversationId.toString(),
    role: message.role,
    content: message.content,
    citations: message.citations.map((citation) => ({
      documentId: citation.documentId,
      documentName: citation.documentName,
      chunkIndex: citation.chunkIndex,
      score: citation.score,
    })),
    createdAt: message.createdAt.toISOString(),
  };
}

export async function listWorkspaceConversations(
  workspaceId: string,
): Promise<PublicConversationDto[]> {
  const conversations = await listConversationsInWorkspace(workspaceId);
  return conversations.map(toPublicConversationDto);
}

export async function getConversationWithMessages(
  conversationId: string,
  workspaceId: string,
): Promise<{ conversation: PublicConversationDto; messages: PublicMessageDto[] }> {
  const conversation = await findConversationByIdInWorkspace(conversationId, workspaceId);
  if (!conversation) {
    throw new NotFoundError('Conversation not found');
  }
  const messages = await listMessagesByConversationInWorkspace(conversationId, workspaceId);
  return {
    conversation: toPublicConversationDto(conversation),
    messages: messages.map(toPublicMessageDto),
  };
}

export async function deleteWorkspaceConversation(
  conversationId: string,
  workspaceId: string,
): Promise<void> {
  const deleted = await deleteConversationInWorkspace(conversationId, workspaceId);
  if (!deleted) {
    throw new NotFoundError('Conversation not found');
  }
  await deleteMessagesByConversationInWorkspace(conversationId, workspaceId);
}
