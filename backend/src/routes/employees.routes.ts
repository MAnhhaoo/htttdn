import { Router } from 'express';
import { EmployeesController } from '../controllers/employees.controller';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../middlewares/validate.middleware';
import {
  CreateEmployeeSchema,
  GetEmployeesPaginationSchema,
  SendEmployeeNotificationSchema,
  UpdateEmployeeProfileSchema,
  UpdateEmployeeScheduleSchema,
  UpdateEmployeeSchema,
  UpdateEmployeeStatusSchema,
} from '../validators/employee.validator';
import type { RouteGuards } from './route-guards.type';

export function createEmployeesRoutes(
  controller: EmployeesController,
  guards: RouteGuards,
): Router {
  const router = Router();
  const adminOnly = [guards.requireAuth, guards.requireRoles('admin')];
  const employeeOnly = [guards.requireAuth, guards.requireRoles('employee')];
  const adminOrEmployee = [
    guards.requireAuth,
    guards.requireRoles('admin', 'employee'),
  ];

  router.get('/profile', ...employeeOnly, controller.getProfile);
  router.patch(
    '/profile',
    ...employeeOnly,
    validateBody(UpdateEmployeeProfileSchema),
    controller.updateProfile,
  );

  router.post(
    '/notifications/send',
    ...adminOnly,
    validateBody(SendEmployeeNotificationSchema),
    controller.sendNotification,
  );
  router.get(
    '/notifications/mine',
    ...employeeOnly,
    controller.getMyNotifications,
  );
  router.patch(
    '/notifications/read-all',
    ...employeeOnly,
    controller.markAllNotificationsRead,
  );
  router.patch(
    '/notifications/:notifId/read',
    ...employeeOnly,
    controller.markNotificationRead,
  );

  router.get(
    '/',
    ...adminOnly,
    validateQuery(GetEmployeesPaginationSchema),
    controller.getEmployees,
  );
  router.get('/departments', ...adminOrEmployee, controller.getDepartments);
  router.get(
    '/:id',
    ...adminOrEmployee,
    validateUuidParam('id'),
    controller.getEmployee,
  );
  router.post(
    '/',
    ...adminOnly,
    validateBody(CreateEmployeeSchema),
    controller.createEmployee,
  );
  router.patch(
    '/:id/schedule',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdateEmployeeScheduleSchema),
    controller.updateSchedule,
  );
  router.patch(
    '/:id/status',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdateEmployeeStatusSchema),
    controller.updateStatus,
  );
  router.patch(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    validateBody(UpdateEmployeeSchema),
    controller.updateEmployee,
  );
  router.delete(
    '/:id',
    ...adminOnly,
    validateUuidParam('id'),
    controller.deleteEmployee,
  );

  return router;
}
