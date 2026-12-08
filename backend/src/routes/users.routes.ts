import { Router } from 'express';
import { UsersController } from '../controllers/users.controller';
import { uploadAvatarImage } from '../middlewares/upload.middleware';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  CreateUserSchema,
  GetUsersPaginationSchema,
  UpdateUserProfileSchema,
  UpdateUserSchema,
  UpdateUserStatusSchema,
} from '../validators/user.validator';
import type { RouteGuards } from './route-guards.type';

export function createUsersRoutes(
  controller: UsersController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const allRoles = [
    guards.requireAuth,
    guards.requireRoles('admin', 'client', 'vendor', 'employee'),
  ];

  router.post(
    '/upload-avatar',
    ...allRoles,
    uploadAvatarImage,
    controller.uploadAvatar,
  );
  router.get(
    '/',
    ...adminOnly,
    validateQuery(GetUsersPaginationSchema),
    controller.getUsers,
  );
  router.post(
    '/',
    ...adminOnly,
    validateBody(CreateUserSchema),
    controller.createUser,
  );
  router.get('/profile', ...allRoles, controller.getProfile);
  router.patch(
    '/profile',
    ...allRoles,
    validateBody(UpdateUserProfileSchema),
    controller.updateProfile,
  );
  router.get('/:id', ...adminOnly, validateUuidParam('id'), controller.getUser);
  router.patch(
    '/:id/status',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdateUserStatusSchema),
    controller.updateUserStatus,
  );
  router.patch(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdateUserSchema),
    controller.updateUser,
  );
  router.delete(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.deleteUser,
  );

  return router;
}
