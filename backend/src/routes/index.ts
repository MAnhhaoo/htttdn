import { Router } from 'express';
import type { AppControllers } from '../container';
import { createAddressesRoutes } from './addresses.routes';
import { createAdminsRoutes } from './admins.routes';
import { createAppRoutes } from './app.routes';
import { createAuthRoutes } from './auth.routes';
import { createCartRoutes } from './cart.routes';
import { createCategoriesRoutes } from './categories.routes';
import { createEmployeesRoutes } from './employees.routes';
import { createExcelRoutes } from './excel.routes';
import { createNotificationsRoutes } from './notifications.routes';
import { createOrdersRoutes } from './orders.routes';
import { createPaymentsRoutes } from './payments.routes';
import { createProductsRoutes } from './products.routes';
import { createPromotionsRoutes } from './promotions.routes';
import { createReportsRoutes } from './reports.routes';
import { createReviewsRoutes } from './reviews.routes';
import type { RouteGuards } from './route-guards.type';
import { createShippingRoutes } from './shipping.routes';
import { createSurveysRoutes } from './surveys.routes';
import { createUsersRoutes } from './users.routes';
import { createVendorsRoutes } from './vendors.routes';
import { createVouchersRoutes } from './vouchers.routes';

// Khởi tạo Router tổng dưới tiền tố /api và gắn toàn bộ 20 nhóm route nghiệp vụ
export function createApiRouter(
  controllers: AppControllers,
  guards: RouteGuards,
): Router {
  const router = Router();

  // Nhóm xác thực & tài khoản (đăng nhập, đăng ký, địa chỉ, quản trị, nhân viên, cửa hàng)
  router.use('/auth', createAuthRoutes(controllers.auth, guards));
  router.use(
    '/addresses',
    createAddressesRoutes(controllers.addresses, guards),
  );
  router.use('/admins', createAdminsRoutes(controllers.admins, guards));
  router.use('/users', createUsersRoutes(controllers.users, guards));
  router.use('/vendors', createVendorsRoutes(controllers.vendors, guards));
  router.use(
    '/employees',
    createEmployeesRoutes(controllers.employees, guards),
  );

  // Nhóm bán hàng (danh mục, sản phẩm, giỏ hàng, đơn hàng, thanh toán, vận chuyển)
  router.use(
    '/categories',
    createCategoriesRoutes(controllers.categories, guards),
  );
  router.use('/products', createProductsRoutes(controllers.products, guards));
  router.use('/cart', createCartRoutes(controllers.cart, guards));
  router.use('/orders', createOrdersRoutes(controllers.orders, guards));
  router.use('/payments', createPaymentsRoutes(controllers.payments, guards));
  router.use('/shipping', createShippingRoutes(controllers.shipping, guards));

  // Nhóm khuyến mãi, tương tác & xuất nhập dữ liệu (voucher, KM 3 tầng, đánh giá, khảo sát, thông báo, Excel)
  router.use('/vouchers', createVouchersRoutes(controllers.vouchers, guards));
  router.use(
    '/promotions',
    createPromotionsRoutes(controllers.promotions, guards),
  );
  router.use('/reviews', createReviewsRoutes(controllers.reviews, guards));
  router.use('/surveys', createSurveysRoutes(controllers.surveys, guards));
  router.use(
    '/notifications',
    createNotificationsRoutes(controllers.notifications, guards),
  );
  router.use('/excel', createExcelRoutes(controllers.excel, guards));

  // Nhóm báo cáo (/admin/reports/*, /vendor/reports/*, /client/reports/*) và healthcheck (/health)
  router.use('/', createReportsRoutes(controllers.reports, guards));
  router.use('/', createAppRoutes(controllers.app, guards));

  // Trả về Router tổng đã gắn đầy đủ endpoint để app.ts mount tại /api
  return router;
}
