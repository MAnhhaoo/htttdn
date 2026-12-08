import { Router } from 'express';
import { VouchersController } from '../controllers/vouchers.controller';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  CatalogOffersQuerySchema,
  CreateVoucherSchema,
  ExtendVoucherSchema,
  PreviewVoucherSchema,
  UpdateVoucherSchema,
  VoucherStatusSchema,
} from '../validators/voucher.validator';
import type { RouteGuards } from './route-guards.type';

export function createVouchersRoutes(
  controller: VouchersController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const adminOrVendor = [
    guards.requireAuth,
    guards.requireRoles('admin', 'vendor'),
  ];
  const shopperRoles = [
    guards.requireAuth,
    guards.requireRoles('client', 'vendor', 'admin'),
  ];

  router.get(
    '/catalog',
    validateQuery(CatalogOffersQuerySchema),
    controller.catalog,
  );
  router.post(
    '/',
    ...adminOrVendor,
    validateBody(CreateVoucherSchema),
    controller.create,
  );
  router.post(
    '/preview',
    ...shopperRoles,
    validateBody(PreviewVoucherSchema),
    controller.preview,
  );
  router.get('/mine', ...adminOrVendor, controller.getMine);
  router.get('/admin/all', ...adminOnly, controller.getAll);
  router.get('/available', ...shopperRoles, controller.getAvailable);

  router.get(
    '/:id/usage',
    ...adminOrVendor,
    validateUuidParam('id'),
    controller.getUsage,
  );
  router.get(
    '/:id',
    ...adminOrVendor,
    validateUuidParam('id'),
    controller.getById,
  );
  router.patch(
    '/:id/extend',
    ...adminOrVendor,
    validateUuidParam('id'),
    validateBody(ExtendVoucherSchema),
    controller.extend,
  );
  router.patch(
    '/:id/status',
    ...adminOrVendor,
    validateUuidParam('id'),
    validateBody(VoucherStatusSchema),
    controller.setStatus,
  );
  router.patch(
    '/:id',
    ...adminOrVendor,
    validateUuidParam('id'),
    validateBody(UpdateVoucherSchema),
    controller.update,
  );
  router.delete(
    '/:id',
    ...adminOrVendor,
    validateUuidParam('id'),
    controller.remove,
  );

  return router;
}
