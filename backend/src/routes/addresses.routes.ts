import { Router } from 'express';
import { AddressesController } from '../controllers/addresses.controller';
import {
  validateBody,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  CreateAddressSchema,
  UpdateAddressSchema,
} from '../validators/address.validator';
import type { RouteGuards } from './route-guards.type';

export function createAddressesRoutes(
  controller: AddressesController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const allowRoles = guards.requireRoles('client', 'vendor', 'admin');

  router.post(
    '/',
    guards.requireAuth,
    allowRoles,
    validateBody(CreateAddressSchema),
    controller.createAddress,
  );
  router.get('/', guards.requireAuth, allowRoles, controller.getUserAddresses);
  router.get(
    '/:id',
    guards.requireAuth,
    allowRoles,
    validateUuidParam('id'),
    controller.getAddress,
  );
  router.patch(
    '/:id',
    guards.requireAuth,
    allowRoles,
    validateUuidParam('id'),
    validateBody(UpdateAddressSchema),
    controller.updateAddress,
  );
  router.delete(
    '/:id',
    guards.requireAuth,
    allowRoles,
    validateUuidParam('id'),
    controller.deleteAddress,
  );

  return router;
}
