import type { Response } from 'express';
import { ForbiddenException } from '../errors/http.error';
import { EmployeesService } from '../services/employees/employees.service';
import type { AppRequest, UserInfo } from '../types/auth.types';
import type {
  CreateEmployeeDto,
  GetEmployeesPaginationDto,
  SendEmployeeNotificationDto,
  UpdateEmployeeDto,
  UpdateEmployeeProfileDto,
  UpdateEmployeeScheduleDto,
  UpdateEmployeeStatusDto,
} from '../validators/employee.validator';

export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  getProfile = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.getEmployeeProfile(
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  updateProfile = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.updateEmployeeProfile(
      req.user!.userID,
      req.body as UpdateEmployeeProfileDto,
    );
    res.status(200).json(result);
  };

  sendNotification = async (req: AppRequest, res: Response) => {
    const body = req.body as SendEmployeeNotificationDto;
    const result = await this.employeesService.sendNotification(
      req.user!.userID,
      {
        ...body,
        employeeId: body.employeeId ?? undefined,
      },
    );
    res.status(201).json(result);
  };

  getMyNotifications = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.getMyNotifications(
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  markAllNotificationsRead = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.markAllNotificationsRead(
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  markNotificationRead = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.markNotificationRead(
      req.user!.userID,
      String(req.params.notifId),
    );
    res.status(200).json(result);
  };

  getEmployees = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.getEmployees(
      req.validatedQuery as GetEmployeesPaginationDto,
    );
    res.status(200).json(result);
  };

  getDepartments = async (_req: AppRequest, res: Response) => {
    const result = await this.employeesService.getDepartments();
    res.status(200).json(result);
  };

  getEmployee = async (req: AppRequest, res: Response) => {
    const id = String(req.params.id);
    this.assertSelfOrAdmin(id, req.user!);
    const result = await this.employeesService.getEmployeeById(id);
    res.status(200).json(result);
  };

  createEmployee = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.createEmployee(
      req.user!.userID,
      req.body as CreateEmployeeDto,
    );
    res.status(201).json(result);
  };

  updateEmployee = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.updateEmployee(
      req.user!.userID,
      String(req.params.id),
      req.body as UpdateEmployeeDto,
    );
    res.status(200).json(result);
  };

  updateSchedule = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.updateSchedule(
      String(req.params.id),
      req.body as UpdateEmployeeScheduleDto,
    );
    res.status(200).json(result);
  };

  updateStatus = async (req: AppRequest, res: Response) => {
    const body = req.body as UpdateEmployeeStatusDto;
    const result = await this.employeesService.updateStatus(
      String(req.params.id),
      body.status,
    );
    res.status(200).json(result);
  };

  deleteEmployee = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.deleteEmployee(
      String(req.params.id),
    );
    res.status(200).json(result);
  };

  private assertSelfOrAdmin(id: string, user: UserInfo) {
    if (user.role !== 'admin' && id !== user.userID) {
      throw new ForbiddenException(
        'Bạn chỉ được xem hồ sơ cá nhân của chính mình',
      );
    }
  }
}
