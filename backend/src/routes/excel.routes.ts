import { Router } from 'express';
import { ExcelController } from '../controllers/excel.controller';
import { uploadStockExcelFile } from '../middlewares/upload.middleware';
import { validateQuery } from '../middlewares/validate.middleware';
import { GetPromotionsQuerySchema } from '../validators/promotion.validator';
import {
  AnalyticsReportQuerySchema,
  TopProductsPeriodQuerySchema,
} from '../validators/report.validator';
import type { RouteGuards } from './route-guards.type';

export function createExcelRoutes(
  controller: ExcelController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const adminOrVendor = [
    guards.requireAuth,
    guards.requireRoles('admin', 'vendor'),
  ];

  router.get(
    '/export/analytics',
    ...adminOnly,
    validateQuery(AnalyticsReportQuerySchema),
    controller.exportAnalytics,
  );
  router.get(
    '/export/top-products-period',
    ...adminOrVendor,
    validateQuery(TopProductsPeriodQuerySchema),
    controller.exportTopProductsPeriod,
  );
  router.get('/export/orders', ...adminOrVendor, controller.exportOrders);
  router.get('/export/products', ...adminOrVendor, controller.exportProducts);
  router.get(
    '/export/promotions',
    ...adminOnly,
    validateQuery(GetPromotionsQuerySchema),
    controller.exportPromotions,
  );
  router.get(
    '/template/stock-import',
    ...adminOrVendor,
    controller.downloadStockTemplate,
  );
  router.post(
    '/import/stock',
    ...adminOrVendor,
    uploadStockExcelFile,
    controller.importStock,
  );

  return router;
}
