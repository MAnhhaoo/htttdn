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
      where: {
        employeeCode: {
          startsWith: prefix,
        },
      },
      orderBy: {
        employeeCode: 'desc',
      },
      select: {
        employeeCode: true,
      },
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
            admin: {
              select: {
                id: true,
                fullName: true,
                email: true,
              },
            },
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
    // Email phải duy nhất trên toàn hệ thống (khách hàng, vendor, admin, nhân viên,
    // kể cả tài khoản đã khóa vì cột email vẫn unique).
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
        permissions: (dto.permissions as any) ?? {},
        adminId,
      },
    });

    // Record initial salary history entry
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

    let hashedPassword: string | undefined = undefined;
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
                  : (dto.permissions as any),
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

  /**
   * Tài khoản nhân viên chỉ khóa (status = inactive), không xóa.
   */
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
        admin: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });
  }

  async getEmployeeProfile(employeeId: string) {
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

    const currentPermissions =
      (employee.permissions as Record<string, any>) || {};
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
        },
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

  async sendNotification(
    adminId: string,
    dto: { employeeId?: string; type?: string; title: string; content: string },
  ) {
    let senderName = 'Ban Quản Trị MIVA';
    try {
      const admin = await this.prisma.extended.admin.findUnique({
        where: { id: adminId },
        select: { fullName: true },
      });
      if (admin?.fullName) senderName = admin.fullName;
    } catch (error) {
      this.logger.warn(
        `Không thể tra cứu tên admin gửi thông báo (${adminId}): ${(error as Error).message}`,
      );
    }

    const newNotif = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      type: dto.type || 'info', // 'info' | 'warning' | 'alert' | 'urgent'
      title: dto.title,
      content: dto.content,
      sender: senderName,
      isRead: false,
      createdAt: new Date().toISOString(),
    };

    if (!dto.employeeId || dto.employeeId === 'all') {
      const employees = await this.prisma.extended.employee.findMany({
        where: { status: 'active' },
        select: { id: true, permissions: true },
      });

      if (employees.length > 0) {
        const updateOps = employees.map((emp) => {
          const perms = (emp.permissions as Record<string, any>) || {};
          const notifications = Array.isArray(perms.notifications)
            ? perms.notifications
            : [];
          const updatedNotifs = [newNotif, ...notifications].slice(0, 50);

          return this.prisma.extended.employee.update({
            where: { id: emp.id },
            select: { id: true },
            data: {
              permissions: {
                ...perms,
                notifications: updatedNotifs,
              },
            },
          });
        });

        if (typeof (this.prisma.extended as any).$transaction === 'function') {
          await this.prisma.extended.$transaction(updateOps);
        } else {
          await Promise.all(updateOps);
        }

        for (const emp of employees) {
          this.realtime.emitToUser(emp.id, 'notification:created', {
            id: newNotif.id,
          });
        }
      }

      return {
        message: `Đã gửi thông báo thành công tới ${employees.length} nhân viên`,
        recipientCount: employees.length,
        notification: newNotif,
      };
    } else {
      const emp = await this.prisma.extended.employee.findUnique({
        where: { id: dto.employeeId },
        select: { id: true, fullName: true, permissions: true },
      });

      if (!emp) {
        throw new NotFoundException('Không tìm thấy nhân viên');
      }

      const perms = (emp.permissions as Record<string, any>) || {};
      const notifications = Array.isArray(perms.notifications)
        ? perms.notifications
        : [];
      const updatedNotifs = [newNotif, ...notifications].slice(0, 50);

      await this.prisma.extended.employee.update({
        where: { id: emp.id },
        select: { id: true },
        data: {
          permissions: {
            ...perms,
            notifications: updatedNotifs,
          },
        },
      });
      this.realtime.emitToUser(emp.id, 'notification:created', {
        id: newNotif.id,
      });

      return {
        message: `Đã gửi thông báo tới nhân viên ${emp.fullName}`,
        notification: newNotif,
      };
    }
  }

  async getMyNotifications(employeeId: string) {
    const [emp, dbNotifications] = await Promise.all([
      this.prisma.extended.employee.findUnique({
        where: { id: employeeId },
        select: { permissions: true },
      }),
      this.prisma.extended.notification
        .findMany({
          where: { employeeId },
          orderBy: { createdAt: 'desc' },
          take: 50,
        })
        .catch(() => []),
    ]);

    if (!emp) {
      throw new NotFoundException('Không tìm thấy nhân viên');
    }

    const perms = (emp.permissions as Record<string, any>) || {};
    const legacyNotifications: any[] = Array.isArray(perms.notifications)
      ? perms.notifications
      : [];

    const mappedDbNotifications = dbNotifications.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      content: n.content,
      message: n.content,
      data: n.data,
      sender:
        n.type === 'order_update' ? 'Hệ thống Đơn hàng' : 'Ban Quản Trị MIVA',
      isRead: n.isRead,
      readAt: n.readAt,
      createdAt: n.createdAt,
    }));

    const seenIds = new Set<string>();
    const merged = [...mappedDbNotifications, ...legacyNotifications]
      .filter((item) => {
        if (!item?.id || seenIds.has(item.id)) return false;
        seenIds.add(item.id);
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime(),
      )
      .slice(0, 60);

    const unreadCount = merged.filter((n) => !n.isRead).length;

    return {
      list: merged,
      unreadCount,
    };
  }

  async markNotificationRead(employeeId: string, notifId: string) {
    const emp = await this.prisma.extended.employee.findUnique({
      where: { id: employeeId },
      select: { permissions: true },
    });

    if (!emp) throw new NotFoundException('Không tìm thấy nhân viên');

    const now = new Date();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        notifId,
      );

    if (isUuid) {
      await this.prisma.extended.notification
        .updateMany({
          where: { id: notifId, employeeId },
          data: { isRead: true, readAt: now },
        })
        .catch(() => null);
    }

    const perms = (emp.permissions as Record<string, any>) || {};
    const notifications: any[] = Array.isArray(perms.notifications)
      ? perms.notifications
      : [];
    const hasLegacyMatch = notifications.some((n) => n.id === notifId);
    if (hasLegacyMatch) {
      const updatedNotifs = notifications.map((n) =>
        n.id === notifId
          ? { ...n, isRead: true, readAt: now.toISOString() }
          : n,
      );

      await this.prisma.extended.employee.update({
        where: { id: employeeId },
        data: {
          permissions: {
            ...perms,
            notifications: updatedNotifs,
          },
        },
      });
    }

    this.realtime.emitToUser(employeeId, 'notification:updated', {
      id: notifId,
    });

    return { success: true };
  }

  async markAllNotificationsRead(employeeId: string) {
    const emp = await this.prisma.extended.employee.findUnique({
      where: { id: employeeId },
      select: { permissions: true },
    });

    if (!emp) throw new NotFoundException('Không tìm thấy nhân viên');

    const now = new Date();
    const dbRes = await this.prisma.extended.notification
      .updateMany({
        where: { employeeId, isRead: false },
        data: { isRead: true, readAt: now },
      })
      .catch(() => ({ count: 0 }));

    const perms = (emp.permissions as Record<string, any>) || {};
    const notifications: any[] = Array.isArray(perms.notifications)
      ? perms.notifications
      : [];
    const updatedNotifs = notifications.map((n) => ({
      ...n,
      isRead: true,
      readAt: now.toISOString(),
    }));

    if (notifications.length > 0) {
      await this.prisma.extended.employee.update({
        where: { id: employeeId },
        data: {
          permissions: {
            ...perms,
            notifications: updatedNotifs,
          },
        },
      });
    }

    const totalUpdated = (dbRes?.count || 0) + updatedNotifs.length;
    this.realtime.emitToUser(employeeId, 'notification:updated', {
      updatedCount: totalUpdated,
    });

    return { success: true, count: totalUpdated };
  }
}
