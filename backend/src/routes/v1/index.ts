import { Router } from 'express';
import { createAuthRouter } from './auth.routes.js';
import { createHealthRouter } from './health.routes.js';

export function createV1Router(): Router {
  const router = Router();
  router.use('/health', createHealthRouter());
  router.use('/auth', createAuthRouter());
  return router;
}
