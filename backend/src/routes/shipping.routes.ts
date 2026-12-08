import { Router } from 'express';
import { ShippingController } from '../controllers/shipping.controller';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  AssignCarrierSchema,
  GetShipmentsQuerySchema,
  UpdateShipmentStatusSchema,
} from '../validators/shipping.validator';
import type { RouteGuards } from './route-guards.type';

export function createShippingRoutes(
  controller: ShippingController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const adminOrEmployee = [
    guards.requireAuth,
    guards.requireRoles('admin', 'employee'),
  ];

  router.get(
    '/shipments',
    ...adminOrEmployee,
    validateQuery(GetShipmentsQuerySchema),
    controller.listShipments,
  );
  router.post(
    '/shipments/random-assign-all',
    ...adminOnly,
    controller.randomAssignAll,
  );
  router.get(
    '/shipments/:id',
    ...adminOrEmployee,
    validateUuidParam('id'),
    controller.getShipment,
  );
  router.patch(
    '/shipments/:id/status',
    ...adminOrEmployee,
    validateUuidParam('id'),
    validateBody(UpdateShipmentStatusSchema),
    controller.updateStatus,
  );
  router.patch(
    '/shipments/:id/assign',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(AssignCarrierSchema),
    controller.assignCarrier,
  );
  router.post(
    '/shipments/:id/random-assign',
    ...adminOnly,
    validateUuidParam('id'),
    controller.randomAssignCarrier,
  );

  return router;
}
