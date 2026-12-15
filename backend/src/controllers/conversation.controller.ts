import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../config/constants.js';
import { UnauthorizedError } from '../errors/AppError.js';
import { sendSuccess } from '../http/apiResponse.js';
import {
  deleteWorkspaceConversation,
  getConversationWithMessages,
  listWorkspaceConversations,
} from '../services/conversation.service.js';

export async function listConversationsController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const conversations = await listWorkspaceConversations(req.auth.workspaceId);
  sendSuccess(res, HTTP_STATUS.OK, { conversations });
}

export async function getConversationMessagesController(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const conversationId = req.params.id ?? '';
  const conversationData = await getConversationWithMessages(conversationId, req.auth.workspaceId);
  sendSuccess(res, HTTP_STATUS.OK, conversationData);
}

export async function deleteConversationController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const conversationId = req.params.id ?? '';
  await deleteWorkspaceConversation(conversationId, req.auth.workspaceId);
  sendSuccess(res, HTTP_STATUS.OK, { deleted: true });
}
