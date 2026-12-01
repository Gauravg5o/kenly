import { Router } from 'express';
import {
  getCsrfTokenController,
  loginController,
  logoutController,
  meController,
  refreshController,
  signupController,
} from '../../controllers/auth.controller.js';
import { asyncHandler } from '../../http/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { createAuthRateLimiter } from '../../middleware/security.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { loginSchema, signupSchema } from '../../schemas/auth.schema.js';

export function createAuthRouter(): Router {
  const router = Router();
  const authRateLimiter = createAuthRateLimiter();

  router.use(authRateLimiter);
  router.get('/csrf', asyncHandler(getCsrfTokenController));
  router.post('/signup', validateRequest({ body: signupSchema }), asyncHandler(signupController));
  router.post('/login', validateRequest({ body: loginSchema }), asyncHandler(loginController));
  router.post('/refresh', asyncHandler(refreshController));
  router.post('/logout', asyncHandler(logoutController));
  router.get('/me', requireAuth, asyncHandler(meController));

  return router;
}
