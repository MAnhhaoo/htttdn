import { Router } from 'express';
import { PaymentsController } from '../controllers/payments.controller';
import {
  validateBody,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  DemoPaymentSchema,
  UpdatePaymentStatusSchema,
} from '../validators/payment.validator';
import type { RouteGuards } from './route-guards.type';

export function createPaymentsRoutes(
  controller: PaymentsController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const clientOnly = [guards.requireAuth, guards.requireRoles('client')];

  router.get('/admin/all', ...adminOnly, controller.all);
  router.get(
    '/order/:orderId',
    guards.requireAuth,
    guards.requireRoles('client', 'vendor', 'admin'),
    validateUuidParam('orderId'),
    controller.getByOrder,
  );
  router.patch(
    '/:id/status',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdatePaymentStatusSchema),
    controller.updateStatus,
  );
  router.post(
    '/demo/:id',
    ...clientOnly,
    validateUuidParam('id'),
    validateBody(DemoPaymentSchema),
    controller.processDemoPayment,
  );

  return router;
}
