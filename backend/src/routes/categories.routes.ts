import { Router } from 'express';
import { CategoriesController } from '../controllers/categories.controller';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  CreateCategorySchema,
  GetCategoriesSchema,
  UpdateCategorySchema,
} from '../validators/category.validator';
import type { RouteGuards } from './route-guards.type';

export function createCategoriesRoutes(
  controller: CategoriesController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];

  router.get('/', validateQuery(GetCategoriesSchema), controller.getCategories);
  router.post(
    '/',
    ...adminOnly,
    validateBody(CreateCategorySchema),
    controller.createCategory,
  );
  router.patch(
    '/:id/toggle-lock',
    ...adminOnly,
    validateUuidParam('id'),
    controller.toggleLock,
  );
  router.patch(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdateCategorySchema),
    controller.updateCategory,
  );
  router.delete(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.deleteCategory,
  );

  return router;
}
