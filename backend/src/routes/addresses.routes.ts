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

// Khai báo các tuyến đường API cho Sổ địa chỉ nhận hàng (/api/addresses)
export function createAddressesRoutes(
  controller: AddressesController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const allowRoles = guards.requireRoles('client', 'vendor', 'admin');

  // POST /api/addresses — Tạo địa chỉ nhận hàng mới
  router.post(
    '/',
    guards.requireAuth,
    allowRoles,
    validateBody(CreateAddressSchema),
    controller.createAddress,
  );
  // GET /api/addresses — Lấy toàn bộ danh sách địa chỉ của người dùng đang đăng nhập
  router.get('/', guards.requireAuth, allowRoles, controller.getUserAddresses);
  // GET /api/addresses/:id — Xem chi tiết 1 địa chỉ theo ID
  router.get(
    '/:id',
    guards.requireAuth,
    allowRoles,
    validateUuidParam('id'),
    controller.getAddress,
  );
  // PATCH /api/addresses/:id — Cập nhật thông tin địa chỉ hoặc đặt làm mặc định
  router.patch(
    '/:id',
    guards.requireAuth,
    allowRoles,
    validateUuidParam('id'),
    validateBody(UpdateAddressSchema),
    controller.updateAddress,
  );
  // DELETE /api/addresses/:id — Xóa mềm địa chỉ nhận hàng
  router.delete(
    '/:id',
    guards.requireAuth,
    allowRoles,
    validateUuidParam('id'),
    controller.deleteAddress,
  );

  // Trả về Express Router của module sổ địa chỉ
  return router;
}
