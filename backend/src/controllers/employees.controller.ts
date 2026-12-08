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

  // Nhân viên xem hồ sơ cá nhân, lịch ca trực và phạm vi phân quyền của chính mình
  getProfile = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.getEmployeeProfile(
      req.user!.userID,
    );
    // Trả về mã 200 kèm thông tin hồ sơ nhân viên
    res.status(200).json(result);
  };

  // Nhân viên tự cập nhật thông tin liên hệ cá nhân (SĐT, địa chỉ, ảnh đại diện)
  updateProfile = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.updateEmployeeProfile(
      req.user!.userID,
      req.body as UpdateEmployeeProfileDto,
    );
    // Trả về mã 200 kèm hồ sơ nhân viên sau khi cập nhật
    res.status(200).json(result);
  };

  // Admin gửi thông báo nội bộ cho 1 nhân viên cụ thể hoặc toàn bộ nhân viên
  sendNotification = async (req: AppRequest, res: Response) => {
    const body = req.body as SendEmployeeNotificationDto;
    const result = await this.employeesService.sendNotification(
      req.user!.userID,
      {
        ...body,
        employeeId: body.employeeId ?? undefined,
      },
    );
    // Trả về mã 201 kèm kết quả gửi thông báo nội bộ
    res.status(201).json(result);
  };

  // Nhân viên lấy danh sách thông báo nội bộ gửi tới mình
  getMyNotifications = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.getMyNotifications(
      req.user!.userID,
    );
    // Trả về mã 200 kèm danh sách thông báo của nhân viên
    res.status(200).json(result);
  };

  // Nhân viên đánh dấu đã đọc toàn bộ thông báo nội bộ
  markAllNotificationsRead = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.markAllNotificationsRead(
      req.user!.userID,
    );
    // Trả về mã 200 kèm kết quả cập nhật trạng thái đọc
    res.status(200).json(result);
  };

  // Nhân viên đánh dấu đã đọc một thông báo nội bộ theo ID
  markNotificationRead = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.markNotificationRead(
      req.user!.userID,
      String(req.params.notifId),
    );
    // Trả về mã 200 kèm kết quả đánh dấu đọc
    res.status(200).json(result);
  };

  // Admin lấy danh sách toàn bộ nhân viên (phân trang, tìm kiếm, lọc theo phòng ban/loại hợp đồng)
  getEmployees = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.getEmployees(
      req.validatedQuery as GetEmployeesPaginationDto,
    );
    // Trả về mã 200 kèm danh sách nhân viên phân trang
    res.status(200).json(result);
  };

  // Lấy danh sách các phòng ban hiện có trong hệ thống
  getDepartments = async (_req: AppRequest, res: Response) => {
    const result = await this.employeesService.getDepartments();
    // Trả về mã 200 kèm mảng tên các phòng ban
    res.status(200).json(result);
  };

  // Xem chi tiết hồ sơ 1 nhân viên theo ID (chỉ Admin hoặc chính nhân viên đó được xem)
  getEmployee = async (req: AppRequest, res: Response) => {
    const id = String(req.params.id);
    this.assertSelfOrAdmin(id, req.user!);
    const result = await this.employeesService.getEmployeeById(id);
    // Trả về mã 200 kèm hồ sơ chi tiết nhân viên
    res.status(200).json(result);
  };

  // Admin tạo tài khoản nhân viên mới (tự sinh mã nhân viên employeeCode)
  createEmployee = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.createEmployee(
      req.user!.userID,
      req.body as CreateEmployeeDto,
    );
    // Trả về mã 201 kèm thông tin nhân viên vừa tạo
    res.status(201).json(result);
  };

  // Admin cập nhật thông tin hồ sơ, phòng ban, chức vụ và phân quyền của nhân viên
  updateEmployee = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.updateEmployee(
      req.user!.userID,
      String(req.params.id),
      req.body as UpdateEmployeeDto,
    );
    // Trả về mã 200 kèm hồ sơ nhân viên sau khi cập nhật
    res.status(200).json(result);
  };

  // Admin cập nhật lịch phân ca trực làm việc cho nhân viên
  updateSchedule = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.updateSchedule(
      String(req.params.id),
      req.body as UpdateEmployeeScheduleDto,
    );
    // Trả về mã 200 kèm lịch ca làm việc mới của nhân viên
    res.status(200).json(result);
  };

  // Admin kích hoạt hoặc tạm khóa tài khoản nhân viên
  updateStatus = async (req: AppRequest, res: Response) => {
    const body = req.body as UpdateEmployeeStatusDto;
    const result = await this.employeesService.updateStatus(
      String(req.params.id),
      body.status,
    );
    // Trả về mã 200 kèm nhân viên với trạng thái mới
    res.status(200).json(result);
  };

  // Admin khóa/xóa mềm tài khoản nhân viên theo ID
  deleteEmployee = async (req: AppRequest, res: Response) => {
    const result = await this.employeesService.deleteEmployee(
      String(req.params.id),
    );
    // Trả về mã 200 kèm kết quả xác nhận đã vô hiệu hóa nhân viên
    res.status(200).json(result);
  };

  // Kiểm tra quyền truy cập hồ sơ: chặn nhân viên xem lén hồ sơ của đồng nghiệp khác
  private assertSelfOrAdmin(id: string, user: UserInfo) {
    if (user.role !== 'admin' && id !== user.userID) {
      throw new ForbiddenException(
        'Bạn chỉ được xem hồ sơ cá nhân của chính mình',
      );
    }
  }
}
