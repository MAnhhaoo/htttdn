import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/common/prisma/prisma.service';
import { StringUtilService } from 'src/common/utils/string-util/string-util.service';
import { assertEmailAvailable } from '../../common/utils/account-email/account-email.util';
import {
  formatPaginatedList,
  normalizePagination,
} from '../../common/utils/paginaton-util/pagintion-util.service';
import { RealtimeService } from '../realtime/realtime.service';
import {
  CreateEmployeeDto,
  GetEmployeesPaginationDto,
  UpdateEmployeeDto,
  UpdateEmployeeProfileDto,
  UpdateEmployeeScheduleDto,
} from './dto/employee.dto';
import {
  getEmployeeNotifications,
  markAllEmployeeNotificationsRead,
  markEmployeeNotificationRead,
  parseEmployeePermissions,
  sendEmployeeNotification,
} from './employees-notifications.helper';

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stringUtilService: StringUtilService,
    private readonly realtime: RealtimeService,
  ) {}

  private async generateEmployeeCode(): Promise<string> {
    const now = new Date();
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prefix = `EMP-${yearMonth}-`;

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

    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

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
          salary: true,
          hourlyRate: true,
          hireDate: true,
          status: true,
          assignedOrderScope: true,
          permissions: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    return {
      ...formatPaginatedList(list, totalItems, { page, itemPerPage }),
      currentPage: page,
    };
  }

  async getDepartments(): Promise<string[]> {
    const emps = await this.prisma.extended.employee.findMany({
      select: { department: true },
      distinct: ['department'],
      orderBy: { department: 'asc' },
    });
    return emps.map((e) => e.department).filter(Boolean);
  }

  async getEmployeeById(id: string) {
    const employee = await this.prisma.extended.employee.findUnique({
      where: { id },
      include: {
        salaryHistories: {
          orderBy: { createdAt: 'desc' },
          include: {
            admin: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    });

    if (!employee) {
      throw new NotFoundException('Không tìm thấy thông tin nhân viên');
    }

    const { password: _p, ...safeEmployee } = employee;
    return safeEmployee;
  }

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
        salary: dto.salary,
        hourlyRate: dto.hourlyRate ?? null,
        hireDate: dto.hireDate ? new Date(dto.hireDate) : new Date(),
        assignedOrderScope: dto.assignedOrderScope || 'assigned_orders',
        permissions: (dto.permissions as Prisma.InputJsonValue) ?? {},
        adminId,
      },
    });

    if (dto.salary > 0 || (dto.hourlyRate && dto.hourlyRate > 0)) {
      await this.prisma.extended.employeeSalaryHistory.create({
        data: {
          employeeId: employee.id,
          newSalary: dto.salary,
          newHourlyRate: dto.hourlyRate ?? null,
          employmentType: dto.employmentType,
          effectiveDate: employee.hireDate,
          reason: 'Mức lương ban đầu khi ký hợp đồng',
          adminId,
        },
      });
    }

    const { password: _p, ...safeEmployee } = employee;
    return safeEmployee;
  }

  async updateEmployee(adminId: string, id: string, dto: UpdateEmployeeDto) {
    const existing = await this.prisma.extended.employee.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy thông tin nhân viên');
    }

    const isSalaryChanged =
      (dto.salary !== undefined &&
        Number(dto.salary) !== Number(existing.salary)) ||
      (dto.hourlyRate !== undefined &&
        Number(dto.hourlyRate || 0) !== Number(existing.hourlyRate || 0)) ||
      (dto.employmentType !== undefined &&
        dto.employmentType !== existing.employmentType);

    if (isSalaryChanged) {
      await this.prisma.extended.employeeSalaryHistory.create({
        data: {
          employeeId: existing.id,
          oldSalary: existing.salary,
          newSalary: dto.salary !== undefined ? dto.salary : existing.salary,
          oldHourlyRate: existing.hourlyRate,
          newHourlyRate:
            dto.hourlyRate !== undefined ? dto.hourlyRate : existing.hourlyRate,
          employmentType: dto.employmentType || existing.employmentType,
          effectiveDate: new Date(),
          reason:
            dto.salaryAdjustmentReason ||
            'Điều chỉnh lương định kỳ từ ban quản trị',
          adminId,
        },
      });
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
        ...(dto.salary !== undefined ? { salary: dto.salary } : {}),
        ...(dto.hourlyRate !== undefined ? { hourlyRate: dto.hourlyRate } : {}),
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

    if (dto.status === 'inactive') {
      this.realtime.disconnectUser(id);
    }

    const { password: _p, ...safeEmployee } = updated;
    return safeEmployee;
  }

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

    return updated;
  }

  async deleteEmployee(id: string) {
    await this.updateStatus(id, 'inactive');
    return { message: 'Đã khóa tài khoản nhân viên thành công' };
  }

  async getSalaryHistory(employeeId: string) {
    const existing = await this.prisma.extended.employee.findUnique({
      where: { id: employeeId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy thông tin nhân viên');
    }

    return this.prisma.extended.employeeSalaryHistory.findMany({
      where: { employeeId },
      orderBy: { effectiveDate: 'desc' },
      include: {
        admin: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  getEmployeeProfile(employeeId: string) {
    return this.getEmployeeById(employeeId);
  }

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
    return safeEmployee;
  }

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

  sendNotification(
    adminId: string,
    dto: { employeeId?: string; type?: string; title: string; content: string },
  ) {
    return sendEmployeeNotification(
      { prisma: this.prisma, realtime: this.realtime, logger: this.logger },
      adminId,
      dto,
    );
  }

  getMyNotifications(employeeId: string) {
    return getEmployeeNotifications(this.prisma, employeeId);
  }

  markNotificationRead(employeeId: string, notifId: string) {
    return markEmployeeNotificationRead(
      { prisma: this.prisma, realtime: this.realtime },
      employeeId,
      notifId,
    );
  }

  markAllNotificationsRead(employeeId: string) {
    return markAllEmployeeNotificationsRead(
      { prisma: this.prisma, realtime: this.realtime },
      employeeId,
    );
  }
}
