import { Router } from 'express';
import { healthCheckController } from '../../controllers/health.controller.js';
import { asyncHandler } from '../../http/asyncHandler.js';

export function createHealthRouter(): Router {
  const router = Router();
  router.get('/', asyncHandler(healthCheckController));
  return router;
}
