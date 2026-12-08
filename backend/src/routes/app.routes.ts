import { Router } from 'express';
import { AppController } from '../controllers/app.controller';
import type { RouteGuards } from './route-guards.type';

export function createAppRoutes(
  controller: AppController,
  guards: RouteGuards,
): Router {
  const router = Router();

  router.get('/health', controller.getHealth);
  router.get(
    '/',
    guards.requireAuth,
    guards.requireActionAccess(),
    controller.getHello,
  );

  return router;
}
