import { Router } from 'express';
import { OrdersController } from '../controllers/orders.controller';
import {
  parsePaginationQuery,
  validateBody,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  AssignOrderSchema,
  CheckoutSchema,
  CheckoutSelectionSchema,
  DecideRefundSchema,
  RefundRequestSchema,
  ReorderSchema,
  UpdateOrderStatusSchema,
  UpdateVendorOrderStatusSchema,
} from '../validators/order.validator';
import type { RouteGuards } from './route-guards.type';

export function createOrdersRoutes(
  controller: OrdersController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const clientOnly = [guards.requireAuth, guards.requireRoles('client')];
  const vendorOnly = [guards.requireAuth, guards.requireRoles('vendor')];
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const adminOrEmployee = [
    guards.requireAuth,
    guards.requireRoles('admin', 'employee'),
  ];
  const allRoles = [
    guards.requireAuth,
    guards.requireRoles('client', 'vendor', 'admin', 'employee'),
  ];

  router.post(
    '/preview',
    ...clientOnly,
    validateBody(CheckoutSelectionSchema),
    controller.preview,
  );
  router.post(
    '/checkout',
    ...clientOnly,
    validateBody(CheckoutSchema),
    controller.checkout,
  );
  router.post(
    '/reorder',
    ...clientOnly,
    validateBody(ReorderSchema),
    controller.reorder,
  );
  router.get('/mine', ...clientOnly, controller.mine);

  router.get('/vendor/mine', ...vendorOnly, controller.vendor);
  router.get('/vendor/orders', ...vendorOnly, controller.vendorOrders);
  router.patch(
    '/vendor-orders/:id/status',
    ...vendorOnly,
    validateUuidParam('id'),
    validateBody(UpdateVendorOrderStatusSchema),
    controller.updateVendorOrderStatus,
  );

  router.get(
    '/admin/all',
    ...adminOrEmployee,
    parsePaginationQuery,
    controller.all,
  );
  router.post('/admin/auto-assign-all', ...adminOnly, controller.autoAssignAll);

  router.post(
    '/:id/auto-assign',
    ...adminOnly,
    validateUuidParam('id'),
    controller.autoAssignOrder,
  );
  router.patch(
    '/:id/assign',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(AssignOrderSchema),
    controller.assignOrder,
  );
  router.get('/:id', ...allRoles, validateUuidParam('id'), controller.get);
  router.patch(
    '/:id/status',
    ...allRoles,
    validateUuidParam('id'),
    validateBody(UpdateOrderStatusSchema),
    controller.updateStatus,
  );
  router.post(
    '/:id/refund-request',
    ...clientOnly,
    validateUuidParam('id'),
    validateBody(RefundRequestSchema),
    controller.requestRefund,
  );
  router.post(
    '/:id/refund-decision',
    guards.requireAuth,
    guards.requireRoles('employee', 'admin'),
    validateUuidParam('id'),
    validateBody(DecideRefundSchema),
    controller.decideRefund,
  );

  return router;
}
