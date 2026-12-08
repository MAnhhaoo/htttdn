import { Router } from 'express';
import { CartController } from '../controllers/cart.controller';
import {
  validateBody,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  AddCartItemSchema,
  UpdateCartItemSchema,
} from '../validators/cart.validator';
import type { RouteGuards } from './route-guards.type';

// Khai báo các tuyến đường API cho Giỏ hàng (/api/cart) — chỉ dành cho vai trò khách hàng (client)
export function createCartRoutes(
  controller: CartController,
  guards: RouteGuards,
): Router {
  const router = Router();
  // Bộ middleware bắt buộc đăng nhập và đúng vai trò client
  const clientOnly = [guards.requireAuth, guards.requireRoles('client')];

  // GET /api/cart — Lấy giỏ hàng hiện tại của khách hàng
  router.get('/', ...clientOnly, controller.get);
  // POST /api/cart/items — Thêm biến thể sản phẩm vào giỏ hàng
  router.post(
    '/items',
    ...clientOnly,
    validateBody(AddCartItemSchema),
    controller.add,
  );
  // PATCH /api/cart/items/:id — Cập nhật số lượng của một dòng sản phẩm trong giỏ
  router.patch(
    '/items/:id',
    ...clientOnly,
    validateUuidParam('id'),
    validateBody(UpdateCartItemSchema),
    controller.update,
  );
  // DELETE /api/cart/items/:id — Xóa một sản phẩm khỏi giỏ hàng
  router.delete(
    '/items/:id',
    ...clientOnly,
    validateUuidParam('id'),
    controller.remove,
  );
  // DELETE /api/cart — Xóa toàn bộ sản phẩm trong giỏ hàng
  router.delete('/', ...clientOnly, controller.clear);

  // Trả về Express Router của module giỏ hàng
  return router;
}
