import { Router } from 'express';
import {
  deleteConversationController,
  getConversationMessagesController,
  listConversationsController,
} from '../../controllers/conversation.controller.js';
import { asyncHandler } from '../../http/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { conversationIdParamSchema } from '../../schemas/chat.schema.js';

export function createConversationRouter(): Router {
  const router = Router();

  router.use(requireAuth);
  router.get('/', asyncHandler(listConversationsController));
  router.get(
    '/:id/messages',
    validateRequest({ params: conversationIdParamSchema }),
    asyncHandler(getConversationMessagesController),
  );
  router.delete(
    '/:id',
    validateRequest({ params: conversationIdParamSchema }),
    asyncHandler(deleteConversationController),
  );

  return router;
}
