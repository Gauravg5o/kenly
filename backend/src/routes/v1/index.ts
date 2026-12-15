import { Router } from 'express';
import { createAuthRouter } from './auth.routes.js';
import { createChatRouter } from './chat.routes.js';
import { createConversationRouter } from './conversation.routes.js';
import { createDocumentRouter } from './document.routes.js';
import { createHealthRouter } from './health.routes.js';
import { createRetrievalRouter } from './retrieval.routes.js';

export function createV1Router(): Router {
  const router = Router();
  router.use('/health', createHealthRouter());
  router.use('/auth', createAuthRouter());
  router.use('/documents', createDocumentRouter());
  router.use('/retrieval', createRetrievalRouter());
  router.use('/chat', createChatRouter());
  router.use('/conversations', createConversationRouter());
  return router;
}
