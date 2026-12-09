import { Router } from 'express';
import { ProductsController } from '../controllers/products.controller';
import { uploadProductImages } from '../middlewares/upload.middleware';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  AdjustStockSchema,
  CreateProductSchema,
  GetProductsPaginationSchema,
  GetVendorProductsPaginationSchema,
  UpdateProductSchema,
} from '../validators/product.validator';
import type { RouteGuards } from './route-guards.type';

export function createProductsRoutes(
  controller: ProductsController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const vendorOnly = [guards.requireAuth, guards.requireRoles('vendor')];
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const clientOnly = [guards.requireAuth, guards.requireRoles('client')];
  const vendorOrAdmin = [
    guards.requireAuth,
    guards.requireRoles('vendor', 'admin'),
  ];

  router.post(
    '/upload-image',
    ...vendorOnly,
    uploadProductImages,
    controller.uploadProductImage,
  );
  router.post(
    '/',
    ...vendorOnly,
    validateBody(CreateProductSchema),
    controller.createProduct,
  );
  router.get(
    '/admin/all',
    ...adminOnly,
    validateQuery(GetVendorProductsPaginationSchema),
    controller.getAdminProducts,
  );
  router.get(
    '/admin/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.getAdminProductById,
  );
  router.get(
    '/vendor/mine',
    ...vendorOnly,
    validateQuery(GetVendorProductsPaginationSchema),
    controller.getVendorProducts,
  );
  router.get(
    '/',
    validateQuery(GetProductsPaginationSchema),
    controller.getProducts,
  );
  router.get(
    '/category/:categorySlug',
    validateQuery(GetProductsPaginationSchema),
    controller.getProductsByCategory,
  );
  router.get('/favorites', ...clientOnly, controller.listFavorites);
  router.get('/best-sellers', controller.getBestSellers);
  router.post(
    '/variants/:variantId/stock',
    ...vendorOrAdmin,
    validateUuidParam('variantId'),
    validateBody(AdjustStockSchema),
    controller.adjustVariantStock,
  );
  router.get(
    '/:id/favorite-status',
    ...clientOnly,
    validateUuidParam('id'),
    controller.favoriteStatus,
  );
  router.post(
    '/:id/favorite',
    ...clientOnly,
    validateUuidParam('id'),
    controller.addFavorite,
  );
  router.delete(
    '/:id/favorite',
    ...clientOnly,
    validateUuidParam('id'),
    controller.removeFavorite,
  );
  router.get(
    '/:id/stock-history',
    ...vendorOrAdmin,
    validateUuidParam('id'),
    controller.getProductStockHistory,
  );
  router.get('/:id', validateUuidParam('id'), controller.getProductById);
  router.patch(
    '/:id',
    ...vendorOrAdmin,
    validateUuidParam('id'),
    validateBody(UpdateProductSchema),
    controller.updateProduct,
  );
  router.delete(
    '/:id',
    ...vendorOnly,
    validateUuidParam('id'),
    controller.deleteProduct,
  );

  return router;
}
