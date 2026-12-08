import { Router } from 'express';
import { ReviewsController } from '../controllers/reviews.controller';
import {
  parsePaginationQuery,
  validateBody,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  CreateReviewSchema,
  UpdateReviewSchema,
} from '../validators/review.validator';
import type { RouteGuards } from './route-guards.type';

export function createReviewsRoutes(
  controller: ReviewsController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const vendorOnly = [guards.requireAuth, guards.requireRoles('vendor')];
  const clientOnly = [guards.requireAuth, guards.requireRoles('client')];

  router.get(
    '/product/:productId',
    validateUuidParam('productId'),
    controller.list,
  );
  router.get('/vendor/mine', ...vendorOnly, controller.listForVendor);
  router.get(
    '/admin/all',
    ...adminOnly,
    parsePaginationQuery,
    controller.listAll,
  );
  router.post(
    '/',
    ...clientOnly,
    validateBody(CreateReviewSchema),
    controller.create,
  );
  router.delete(
    '/admin/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.moderateRemove,
  );
  router.patch(
    '/:id',
    ...clientOnly,
    validateUuidParam('id'),
    validateBody(UpdateReviewSchema),
    controller.update,
  );
  router.delete(
    '/:id',
    ...clientOnly,
    validateUuidParam('id'),
    controller.remove,
  );

  return router;
}
