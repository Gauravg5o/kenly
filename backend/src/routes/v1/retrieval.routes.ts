import { Router } from 'express';
import { searchRetrievalController } from '../../controllers/retrieval.controller.js';
import { asyncHandler } from '../../http/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { retrievalSearchSchema } from '../../schemas/retrieval.schema.js';

export function createRetrievalRouter(): Router {
  const router = Router();

  router.use(requireAuth);
  router.post(
    '/search',
    validateRequest({ body: retrievalSearchSchema }),
    asyncHandler(searchRetrievalController),
  );

  return router;
}
