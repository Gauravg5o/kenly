import { Router } from 'express';
import {
  deleteDocumentController,
  getDocumentController,
  listDocumentsController,
  retryDocumentController,
  uploadDocumentController,
} from '../../controllers/document.controller.js';
import { asyncHandler } from '../../http/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { createDocumentPollingRateLimiter } from '../../middleware/security.middleware.js';
import { singleDocumentUploadMiddleware } from '../../middleware/upload.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { documentIdParamSchema } from '../../schemas/document.schema.js';

export function createDocumentRouter(): Router {
  const router = Router();
  const pollingRateLimiter = createDocumentPollingRateLimiter();

  router.use(requireAuth);
  router.get('/', pollingRateLimiter, asyncHandler(listDocumentsController));
  router.post('/', singleDocumentUploadMiddleware, asyncHandler(uploadDocumentController));
  router.get(
    '/:id',
    pollingRateLimiter,
    validateRequest({ params: documentIdParamSchema }),
    asyncHandler(getDocumentController),
  );
  router.delete(
    '/:id',
    validateRequest({ params: documentIdParamSchema }),
    asyncHandler(deleteDocumentController),
  );
  router.post(
    '/:id/retry',
    validateRequest({ params: documentIdParamSchema }),
    asyncHandler(retryDocumentController),
  );

  return router;
}
