import { Router } from 'express';
import { NotificationsController } from '../controllers/notifications.controller';
import {
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import { GetNotificationsQuerySchema } from '../validators/notification.validator';
import type { RouteGuards } from './route-guards.type';

export function createNotificationsRoutes(
  controller: NotificationsController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const allRoles = [
    guards.requireAuth,
    guards.requireRoles('client', 'vendor', 'admin', 'employee'),
  ];

  router.get(
    '/',
    ...allRoles,
    validateQuery(GetNotificationsQuerySchema),
    controller.list,
  );
  router.get('/unread-count', ...allRoles, controller.unreadCount);
  router.patch('/read-all', ...allRoles, controller.markAllRead);
  router.patch(
    '/:id/read',
    ...allRoles,
    validateUuidParam('id'),
    controller.markRead,
  );

  return router;
}
