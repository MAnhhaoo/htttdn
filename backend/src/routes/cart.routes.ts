import { Router } from 'express';
import { CartController } from '../controllers/cart.controller';
import {
  validateBody,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  AddCartItemSchema,
  UpdateCartItemSchema,
} from '../validators/cart.validator';
import type { RouteGuards } from './route-guards.type';

export function createCartRoutes(
  controller: CartController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const clientOnly = [guards.requireAuth, guards.requireRoles('client')];

  router.get('/', ...clientOnly, controller.get);
  router.post(
    '/items',
    ...clientOnly,
    validateBody(AddCartItemSchema),
    controller.add,
  );
  router.patch(
    '/items/:id',
    ...clientOnly,
    validateUuidParam('id'),
    validateBody(UpdateCartItemSchema),
    controller.update,
  );
  router.delete(
    '/items/:id',
    ...clientOnly,
    validateUuidParam('id'),
    controller.remove,
  );
  router.delete('/', ...clientOnly, controller.clear);

  return router;
}
