import { Router } from 'express';
import { AdminsController } from '../controllers/admins.controller';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  GetAdminsPaginationSchema,
  UpdateAdminProfileSchema,
  UpdateAdminSchema,
} from '../validators/admin.validator';
import type { RouteGuards } from './route-guards.type';

export function createAdminsRoutes(
  controller: AdminsController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];

  router.get(
    '/',
    ...adminOnly,
    validateQuery(GetAdminsPaginationSchema),
    controller.getAdmins,
  );
  router.get('/profile', ...adminOnly, controller.getProfile);
  router.patch(
    '/profile',
    ...adminOnly,
    validateBody(UpdateAdminProfileSchema),
    controller.updateProfile,
  );
  router.get(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.getAdmin,
  );
  router.patch(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdateAdminSchema),
    controller.updateAdmin,
  );
  router.delete(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.deleteAdmin,
  );

  return router;
}
