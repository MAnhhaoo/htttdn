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

export function createApiRouter(
  controllers: AppControllers,
  guards: RouteGuards,
): Router {
  const router = Router();

  router.use('/auth', createAuthRoutes(controllers.auth, guards));
  router.use(
    '/addresses',
    createAddressesRoutes(controllers.addresses, guards),
  );
  router.use('/admins', createAdminsRoutes(controllers.admins, guards));
  router.use('/cart', createCartRoutes(controllers.cart, guards));
  router.use(
    '/categories',
    createCategoriesRoutes(controllers.categories, guards),
  );
  router.use(
    '/employees',
    createEmployeesRoutes(controllers.employees, guards),
  );
  router.use('/excel', createExcelRoutes(controllers.excel, guards));
  router.use(
    '/notifications',
    createNotificationsRoutes(controllers.notifications, guards),
  );
  router.use('/orders', createOrdersRoutes(controllers.orders, guards));
  router.use('/payments', createPaymentsRoutes(controllers.payments, guards));
  router.use('/products', createProductsRoutes(controllers.products, guards));
  router.use(
    '/promotions',
    createPromotionsRoutes(controllers.promotions, guards),
  );
  router.use('/reviews', createReviewsRoutes(controllers.reviews, guards));
  router.use('/shipping', createShippingRoutes(controllers.shipping, guards));
  router.use('/surveys', createSurveysRoutes(controllers.surveys, guards));
  router.use('/users', createUsersRoutes(controllers.users, guards));
  router.use('/vendors', createVendorsRoutes(controllers.vendors, guards));
  router.use('/vouchers', createVouchersRoutes(controllers.vouchers, guards));

  // Root-mounted routes under /api (/admin/reports/*, /vendor/reports/*, /client/reports/*, /health, /)
  router.use('/', createReportsRoutes(controllers.reports, guards));
  router.use('/', createAppRoutes(controllers.app, guards));

  return router;
}
