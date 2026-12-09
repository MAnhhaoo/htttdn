import { Router } from 'express';
import { PromotionsController } from '../controllers/promotions.controller';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  CreatePromotionCampaignSchema,
  GetActivePromotionsQuerySchema,
  GetPromotionsQuerySchema,
  TogglePromotionCampaignSchema,
  UpdatePromotionCampaignSchema,
} from '../validators/promotion.validator';
import type { RouteGuards } from './route-guards.type';

export function createPromotionsRoutes(
  controller: PromotionsController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const adminOrVendor = [
    guards.requireAuth,
    guards.requireRoles('admin', 'vendor'),
  ];

  router.get(
    '/active',
    validateQuery(GetActivePromotionsQuerySchema),
    controller.getActive,
  );
  router.get(
    '/',
    ...adminOrVendor,
    validateQuery(GetPromotionsQuerySchema),
    controller.list,
  );
  router.get(
    '/:id',
    ...adminOrVendor,
    validateUuidParam('id'),
    controller.getById,
  );
  router.post(
    '/',
    ...adminOnly,
    validateBody(CreatePromotionCampaignSchema),
    controller.create,
  );
  router.patch(
    '/:id/toggle',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(TogglePromotionCampaignSchema),
    controller.toggle,
  );
  router.patch(
    '/:id/toggle-active',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(TogglePromotionCampaignSchema),
    controller.toggle,
  );
  router.patch(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdatePromotionCampaignSchema),
    controller.update,
  );
  router.delete(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.remove,
  );

  return router;
}
