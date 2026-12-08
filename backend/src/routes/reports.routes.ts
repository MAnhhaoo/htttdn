import { Router } from 'express';
import { ReportsController } from '../controllers/reports.controller';
import {
  validateBody,
  validateQuery,
} from '../middlewares/validate.middleware';
import {
  AnalyticsReportQuerySchema,
  CustomerReportQuerySchema,
  TopProductsPeriodQuerySchema,
  UpdateFinanceConfigSchema,
} from '../validators/report.validator';
import type { RouteGuards } from './route-guards.type';

export function createReportsRoutes(
  controller: ReportsController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const vendorOnly = [guards.requireAuth, guards.requireRoles('vendor')];
  const clientOnly = [guards.requireAuth, guards.requireRoles('client')];

  router.get(
    '/admin/reports/finance-config',
    ...adminOnly,
    controller.getFinanceConfig,
  );
  router.post(
    '/admin/reports/finance-config',
    ...adminOnly,
    validateBody(UpdateFinanceConfigSchema),
    controller.updateFinanceConfig,
  );
  router.get(
    '/admin/reports/analytics',
    ...adminOnly,
    validateQuery(AnalyticsReportQuerySchema),
    controller.adminAnalytics,
  );
  router.get(
    '/admin/reports/top-products-period',
    ...adminOnly,
    validateQuery(TopProductsPeriodQuerySchema),
    controller.adminTopProductsPeriod,
  );
  router.get(
    '/admin/reports/customers',
    ...adminOnly,
    validateQuery(CustomerReportQuerySchema),
    controller.adminCustomers,
  );
  router.get(
    '/admin/reports/customer-analytics',
    ...adminOnly,
    controller.customerAnalytics,
  );
  router.get(
    '/vendor/reports/customers',
    ...vendorOnly,
    validateQuery(CustomerReportQuerySchema),
    controller.vendorCustomers,
  );
  router.get(
    '/vendor/reports/top-products-period',
    ...vendorOnly,
    validateQuery(TopProductsPeriodQuerySchema),
    controller.vendorTopProductsPeriod,
  );
  router.get(
    '/client/reports/my-spending',
    ...clientOnly,
    controller.clientMySpending,
  );

  return router;
}
