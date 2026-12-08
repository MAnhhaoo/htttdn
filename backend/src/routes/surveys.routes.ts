import { Router } from 'express';
import { SurveysController } from '../controllers/surveys.controller';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  CreateSurveySchema,
  ExtendSurveySchema,
  GetSurveyInboxQuerySchema,
  GetSurveyResultsQuerySchema,
  GetSurveysQuerySchema,
  SubmitSurveySchema,
  SurveyStatusSchema,
  UpdateSurveySchema,
} from '../validators/survey.validator';
import type { RouteGuards } from './route-guards.type';

export function createSurveysRoutes(
  controller: SurveysController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const clientOnly = [guards.requireAuth, guards.requireRoles('client')];
  const adminOrVendor = [
    guards.requireAuth,
    guards.requireRoles('admin', 'vendor'),
  ];
  const clientOrVendor = [
    guards.requireAuth,
    guards.requireRoles('client', 'vendor'),
  ];

  router.post(
    '/',
    ...adminOrVendor,
    validateBody(CreateSurveySchema),
    controller.create,
  );
  router.get('/templates', ...adminOrVendor, controller.getTemplates);
  router.get(
    '/mine',
    ...adminOrVendor,
    validateQuery(GetSurveysQuerySchema),
    controller.listMine,
  );
  router.get(
    '/admin/all',
    ...adminOnly,
    validateQuery(GetSurveysQuerySchema),
    controller.listAll,
  );

  router.get(
    '/inbox',
    ...clientOrVendor,
    validateQuery(GetSurveyInboxQuerySchema),
    controller.listInbox,
  );
  router.get(
    '/inbox/:responseId',
    ...clientOrVendor,
    validateUuidParam('responseId'),
    controller.getInboxDetail,
  );
  router.patch(
    '/inbox/:responseId/open',
    ...clientOrVendor,
    validateUuidParam('responseId'),
    controller.openResponse,
  );
  router.post(
    '/inbox/:responseId/responses',
    ...clientOrVendor,
    validateUuidParam('responseId'),
    validateBody(SubmitSurveySchema),
    controller.submitResponse,
  );
  router.patch(
    '/inbox/:responseId/skip',
    ...clientOrVendor,
    validateUuidParam('responseId'),
    controller.skipResponse,
  );

  router.get(
    '/orders/:orderId/pending',
    ...clientOnly,
    validateUuidParam('orderId'),
    controller.listPendingForOrder,
  );

  router.get(
    '/:id/manage',
    ...adminOrVendor,
    validateUuidParam('id'),
    controller.getManagementDetail,
  );
  router.get(
    '/:id/results',
    ...adminOrVendor,
    validateUuidParam('id'),
    validateQuery(GetSurveyResultsQuerySchema),
    controller.getResults,
  );
  router.get(
    '/:id/orders/:orderId/my-response',
    ...clientOnly,
    validateUuidParam('id', 'orderId'),
    controller.getMyResponse,
  );
  router.post(
    '/:id/orders/:orderId/responses',
    ...clientOnly,
    validateUuidParam('id', 'orderId'),
    validateBody(SubmitSurveySchema),
    controller.submit,
  );
  router.patch(
    '/:id/orders/:orderId/skip',
    ...clientOnly,
    validateUuidParam('id', 'orderId'),
    controller.skip,
  );
  router.patch(
    '/:id/extend',
    ...adminOrVendor,
    validateUuidParam('id'),
    validateBody(ExtendSurveySchema),
    controller.extend,
  );
  router.patch(
    '/:id/status',
    ...adminOrVendor,
    validateUuidParam('id'),
    validateBody(SurveyStatusSchema),
    controller.changeStatus,
  );
  router.patch(
    '/:id',
    ...adminOrVendor,
    validateUuidParam('id'),
    validateBody(UpdateSurveySchema),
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
