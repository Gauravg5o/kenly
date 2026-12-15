import { Router } from 'express';
import { streamChatController } from '../../controllers/chat.controller.js';
import { asyncHandler } from '../../http/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { createChatRateLimiter } from '../../middleware/security.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { chatRequestSchema } from '../../schemas/chat.schema.js';

export function createChatRouter(): Router {
  const router = Router();
  const chatRateLimiter = createChatRateLimiter();

  router.use(requireAuth);
  router.post(
    '/',
    chatRateLimiter,
    validateRequest({ body: chatRequestSchema }),
    asyncHandler(streamChatController),
  );

  return router;
}
