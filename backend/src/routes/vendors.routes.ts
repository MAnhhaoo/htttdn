import { Router } from 'express';
import { VendorsController } from '../controllers/vendors.controller';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  ApproveRegistrationSchema,
  GetVendorsPaginationSchema,
  RejectRegistrationSchema,
  RenewSubscriptionSchema,
  UpdateVendorProfileSchema,
  UpdateVendorSchema,
} from '../validators/vendor.validator';
import type { RouteGuards } from './route-guards.type';

export function createVendorsRoutes(
  controller: VendorsController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const vendorOnly = [guards.requireAuth, guards.requireRoles('vendor')];
  const adminOrEmployee = [
    guards.requireAuth,
    guards.requireRoles('admin', 'employee'),
  ];

  router.get(
    '/',
    ...adminOnly,
    validateQuery(GetVendorsPaginationSchema),
    controller.getVendors,
  );
  router.get('/profile', ...vendorOnly, controller.getProfile);
  router.patch(
    '/profile',
    ...vendorOnly,
    validateBody(UpdateVendorProfileSchema),
    controller.updateProfile,
  );
  router.get('/subscription/me', ...vendorOnly, controller.getSubscriptionMe);
  router.post(
    '/subscription/renew',
    ...vendorOnly,
    validateBody(RenewSubscriptionSchema),
    controller.renewSubscription,
  );

  router.get(
    '/admin/registrations',
    ...adminOrEmployee,
    controller.getRegistrations,
  );
  router.patch(
    '/admin/registrations/:id/approve',
    ...adminOrEmployee,
    validateUuidParam('id'),
    validateBody(ApproveRegistrationSchema),
    controller.approveRegistration,
  );
  router.patch(
    '/admin/registrations/:id/reject',
    ...adminOrEmployee,
    validateUuidParam('id'),
    validateBody(RejectRegistrationSchema),
    controller.rejectRegistration,
  );

  router.get(
    '/public/:id',
    validateUuidParam('id'),
    controller.getPublicVendorProfile,
  );
  router.get(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.getVendor,
  );
  router.patch(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdateVendorSchema),
    controller.updateVendor,
  );
  router.delete(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.deleteVendor,
  );

  return router;
}
