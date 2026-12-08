import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { validateBody } from '../middlewares/validate.middleware';
import { SignInSchema, SignUpSchema } from '../validators/auth.validator';
import type { RouteGuards } from './route-guards.type';

export function createAuthRoutes(
  controller: AuthController,
  guards: RouteGuards,
): Router {
  const router = Router();

  router.post('/sign-up', validateBody(SignUpSchema), controller.signUp);
  router.post(
    '/sign-up/vendor',
    validateBody(SignUpSchema),
    controller.signUpVendor,
  );
  router.post('/sign-in', validateBody(SignInSchema), controller.signIn);
  router.post('/refresh-token', controller.refreshToken);
  router.post('/sign-out', controller.signOut);
  router.get(
    '/me',
    guards.requireAuth,
    guards.requireActionAccess(),
    controller.me,
  );

  return router;
}
