import { AppLogger as Logger } from '../../config/logger.config';
import {
  BadRequestException,
  NotFoundException,
} from '../../errors/http.error';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../config/database.config';
import { StringUtilService } from '../../utils/string.util';
import { assertEmailAvailable } from '../../utils/account-email.util';
import {
  formatPaginatedList,
  normalizePagination,
} from '../../utils/pagination.util';
import { RealtimeService } from '../../realtime/realtime.service';
import {
  CreateEmployeeDto,
  GetEmployeesPaginationDto,
  UpdateEmployeeDto,
  UpdateEmployeeProfileDto,
  UpdateEmployeeScheduleDto,
} from '../../validators/employee.validator';
import {
  getEmployeeNotifications,
  markAllEmployeeNotificationsRead,
  markEmployeeNotificationRead,
  parseEmployeePermissions,
  sendEmployeeNotification,
} from './employees-notifications.helper';

// Service quản lý nhân sự nội bộ (hồ sơ nhân viên, mã nhân viên, ca làm việc và thông báo nội bộ)
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stringUtilService: StringUtilService,
    private readonly realtime: RealtimeService,
  ) {}

  // Tự động sinh mã nhân viên nối tiếp theo định dạng EMP-YYYYMM-XXXX
  private async generateEmployeeCode(): Promise<string> {
    const now = new Date();
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prefix = `EMP-${yearMonth}-`;

    // Tìm nhân viên có mã lớn nhất trong tháng hiện tại để tăng số thứ tự lên 1
    const lastEmployee = await this.prisma.extended.employee.findFirst({
      where: { employeeCode: { startsWith: prefix } },
      orderBy: { employeeCode: 'desc' },
      select: { employeeCode: true },
    });

    let nextSeq = 1;
    if (lastEmployee?.employeeCode) {
      const parts = lastEmployee.employeeCode.split('-');
      if (parts.length === 3) {
        const seq = parseInt(parts[2], 10);
        if (!isNaN(seq)) {
          nextSeq = seq + 1;
        }
      }
    }

    // Trả về chuỗi mã nhân viên mới duy nhất
    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  // Lấy danh sách nhân viên có phân trang, hỗ trợ lọc phòng ban, hình thức làm việc, trạng thái và từ khóa
  async getEmployees(query: GetEmployeesPaginationDto) {
    const { page, itemPerPage, skip } = normalizePagination(query);
    const { q, search, department, employmentType, status } = query;
    const keyword = (q ?? search)?.trim();

    const where: Prisma.EmployeeWhereInput = {
      ...(department ? { department } : {}),
      ...(employmentType ? { employmentType } : {}),
      ...(status ? { status } : {}),
      ...(keyword
        ? {
            OR: [
              { fullName: { contains: keyword, mode: 'insensitive' } },
              { email: { contains: keyword, mode: 'insensitive' } },
              { employeeCode: { contains: keyword, mode: 'insensitive' } },
              { phone: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [totalItems, list] = await Promise.all([
      this.prisma.extended.employee.count({ where }),
      this.prisma.extended.employee.findMany({
        where,
        skip,
        take: itemPerPage,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          email: true,
          phone: true,
          avatarUrl: true,
          department: true,
          position: true,
          employmentType: true,
          hireDate: true,
          status: true,
          assignedOrderScope: true,
          permissions: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    // Trả về danh sách nhân viên đã phân trang kèm currentPage
    return {
      ...formatPaginatedList(list, totalItems, { page, itemPerPage }),
      currentPage: page,
    };
  }

  // Lấy danh sách tên các phòng ban không trùng lặp hiện có trong hệ thống
  async getDepartments(): Promise<string[]> {
    const emps = await this.prisma.extended.employee.findMany({
      select: { department: true },
      distinct: ['department'],
      orderBy: { department: 'asc' },
    });
    // Trả về mảng tên phòng ban hợp lệ (đã lọc bỏ giá trị rỗng)
    return emps.map((e) => e.department).filter(Boolean);
  }

  // Lấy thông tin chi tiết một nhân viên theo id (đã loại bỏ mật khẩu)
  async getEmployeeById(id: string) {
    const employee = await this.prisma.extended.employee.findUnique({
      where: { id },
    });

    if (!employee) {
      throw new NotFoundException('Không tìm thấy thông tin nhân viên');
    }

    const { password: _p, ...safeEmployee } = employee;
    // Trả về hồ sơ nhân viên an toàn không chứa trường password
    return safeEmployee;
  }

  // Tạo tài khoản nhân viên mới với email duy nhất, mật khẩu băm và mã nhân viên tự động
  async createEmployee(adminId: string, dto: CreateEmployeeDto) {
    const email = dto.email.trim().toLowerCase();
    await assertEmailAvailable(this.prisma.extended, email);

    const hashedPassword = await this.stringUtilService.hash(dto.password);
    const employeeCode = await this.generateEmployeeCode();

    const employee = await this.prisma.extended.employee.create({
      data: {
        employeeCode,
        fullName: dto.fullName,
        email,
        password: hashedPassword,
        phone: dto.phone || null,
        avatarUrl: dto.avatarUrl || null,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
        gender: dto.gender || null,
        citizenId: dto.citizenId || null,
        address: dto.address || null,
        department: dto.department,
        position: dto.position,
        employmentType: dto.employmentType,
        hireDate: dto.hireDate ? new Date(dto.hireDate) : new Date(),
        assignedOrderScope: dto.assignedOrderScope || 'assigned_orders',
        permissions: (dto.permissions as Prisma.InputJsonValue) ?? {},
        adminId,
      },
    });

    const { password: _p, ...safeEmployee } = employee;
    // Trả về hồ sơ nhân viên vừa tạo (không kèm mật khẩu)
    return safeEmployee;
  }

  // Cập nhật thông tin hồ sơ, quyền hạn, phòng ban hoặc mật khẩu của nhân viên
  async updateEmployee(_adminId: string, id: string, dto: UpdateEmployeeDto) {
    const existing = await this.prisma.extended.employee.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy thông tin nhân viên');
    }

    let hashedPassword: string | undefined;
    if (dto.password) {
      hashedPassword = await this.stringUtilService.hash(dto.password);
    }

    const updated = await this.prisma.extended.employee.update({
      where: { id },
      data: {
        ...(dto.fullName ? { fullName: dto.fullName } : {}),
        ...(hashedPassword ? { password: hashedPassword } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
        ...(dto.dateOfBirth ? { dateOfBirth: new Date(dto.dateOfBirth) } : {}),
        ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
        ...(dto.citizenId !== undefined ? { citizenId: dto.citizenId } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.department ? { department: dto.department } : {}),
        ...(dto.position ? { position: dto.position } : {}),
        ...(dto.employmentType ? { employmentType: dto.employmentType } : {}),
        ...(dto.hireDate ? { hireDate: new Date(dto.hireDate) } : {}),
        ...(dto.status ? { status: dto.status, deletedAt: null } : {}),
        ...(dto.assignedOrderScope
          ? { assignedOrderScope: dto.assignedOrderScope }
          : {}),
        ...(dto.permissions !== undefined
          ? {
              permissions:
                dto.permissions === null
                  ? Prisma.JsonNull
                  : (dto.permissions as Prisma.InputJsonValue),
            }
          : {}),
      },
    });

    // Nếu chuyển nhân viên sang trạng thái inactive thì ngắt phiên socket realtime
    if (dto.status === 'inactive') {
      this.realtime.disconnectUser(id);
    }

    const { password: _p, ...safeEmployee } = updated;
    // Trả về thông tin nhân viên sau khi đã cập nhật (đã ẩn password)
    return safeEmployee;
  }

  // Cập nhật nhanh trạng thái làm việc (active/inactive) của nhân viên
  async updateStatus(id: string, status: 'active' | 'inactive') {
    if (status !== 'active' && status !== 'inactive') {
      throw new BadRequestException(
        'Trạng thái chỉ được là active hoặc inactive',
      );
    }
    const existing = await this.prisma.extended.employee.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy thông tin nhân viên');
    }

    const updated = await this.prisma.extended.employee.update({
      where: { id },
      data: { status, deletedAt: null },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        status: true,
      },
    });

    if (status === 'inactive') {
      this.realtime.disconnectUser(id);
    }

    // Trả về thông tin tóm tắt nhân viên với trạng thái mới
    return updated;
  }

  // Khóa tài khoản nhân viên thay vì xóa cứng khỏi cơ sở dữ liệu
  async deleteEmployee(id: string) {
    await this.updateStatus(id, 'inactive');
    // Trả về thông báo xác nhận đã khóa tài khoản nhân viên thành công
    return { message: 'Đã khóa tài khoản nhân viên thành công' };
  }

  // Lấy hồ sơ cá nhân của nhân viên đang đăng nhập
  getEmployeeProfile(employeeId: string) {
    // Trả về thông tin hồ sơ nhân viên hiện tại
    return this.getEmployeeById(employeeId);
  }

  // Cho phép nhân viên tự cập nhật thông tin liên hệ cá nhân (số điện thoại, địa chỉ, ảnh đại diện)
  async updateEmployeeProfile(
    employeeId: string,
    data: UpdateEmployeeProfileDto,
  ) {
    const updated = await this.prisma.extended.employee.update({
      where: { id: employeeId },
      data: {
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.address !== undefined ? { address: data.address } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
      },
    });
    const { password: _p, ...safeEmployee } = updated;
    // Trả về hồ sơ cá nhân nhân viên sau khi đã cập nhật
    return safeEmployee;
  }

  // Cập nhật lịch phân công ca làm việc của nhân viên (lưu trong trường JSON permissions.schedule)
  async updateSchedule(id: string, scheduleData: UpdateEmployeeScheduleDto) {
    const employee = await this.prisma.extended.employee.findUnique({
      where: { id },
    });
    if (!employee) {
      throw new NotFoundException('Không tìm thấy thông tin nhân viên');
    }

    const currentPermissions = parseEmployeePermissions(employee.permissions);
    const newSchedule = {
      shiftName: scheduleData.shiftName || 'Ca hành chính',
      shiftStart: scheduleData.shiftStart || '08:30',
      shiftEnd: scheduleData.shiftEnd || '16:30',
      shiftHours: Number(scheduleData.shiftHours || 8),
      workDays: scheduleData.workDays || ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
      note: scheduleData.note || '',
      updatedAt: new Date().toISOString(),
    };

    const updated = await this.prisma.extended.employee.update({
      where: { id },
      data: {
        permissions: {
          ...currentPermissions,
          schedule: newSchedule,
        } as Prisma.InputJsonValue,
      },
    });

    // Trả về thông báo thành công, lịch ca mới và thông tin cơ bản của nhân viên
    return {
      message: 'Cập nhật lịch phân công ca làm việc thành công',
      schedule: newSchedule,
      employee: {
        id: updated.id,
        fullName: updated.fullName,
        employeeCode: updated.employeeCode,
      },
    };
  }

  // Gửi thông báo nội bộ từ admin tới một nhân viên hoặc toàn bộ nhân viên đang hoạt động
  sendNotification(
    adminId: string,
    dto: { employeeId?: string; type?: string; title: string; content: string },
  ) {
    // Trả về kết quả gửi thông báo nội bộ (số lượng nhân viên nhận được)
    return sendEmployeeNotification(
      { prisma: this.prisma, realtime: this.realtime, logger: this.logger },
      adminId,
      dto,
    );
  }

  // Lấy danh sách thông báo nội bộ của nhân viên đang đăng nhập
  getMyNotifications(employeeId: string) {
    // Trả về danh sách thông báo và số lượng chưa đọc của nhân viên
    return getEmployeeNotifications(this.prisma, employeeId);
  }

  // Đánh dấu một thông báo nội bộ của nhân viên là đã đọc
  markNotificationRead(employeeId: string, notifId: string) {
    // Trả về thông báo sau khi đã đánh dấu đọc
    return markEmployeeNotificationRead(
      { prisma: this.prisma, realtime: this.realtime },
      employeeId,
      notifId,
    );
  }

  // Đánh dấu tất cả thông báo nội bộ của nhân viên là đã đọc
  markAllNotificationsRead(employeeId: string) {
    // Trả về số lượng thông báo vừa được đánh dấu đã đọc
    return markAllEmployeeNotificationsRead(
      { prisma: this.prisma, realtime: this.realtime },
      employeeId,
    );
  }
}
