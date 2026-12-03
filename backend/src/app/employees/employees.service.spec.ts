import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EmploymentType } from '@prisma/client';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import type { StringUtilService } from 'src/common/utils/string-util/string-util.service';
import type { RealtimeService } from '../realtime/realtime.service';
import { EmployeesService } from './employees.service';

describe('EmployeesService', () => {
  function createDeps() {
    const extended = {
      client: { findFirst: jest.fn().mockResolvedValue(null) },
      vendor: { findFirst: jest.fn().mockResolvedValue(null) },
      admin: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue({ fullName: 'Super Admin' }),
      },
      employee: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      employeeSalaryHistory: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      notification: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };

    const prisma = { extended } as unknown as PrismaService;
    const stringUtilMock = {
      hash: jest.fn().mockResolvedValue('hashed-pw'),
    };
    const realtimeMock = {
      disconnectUser: jest.fn(),
      emitToUser: jest.fn(),
    };

    const service = new EmployeesService(
      prisma,
      stringUtilMock as unknown as StringUtilService,
      realtimeMock as unknown as RealtimeService,
    );
    return {
      service,
      extended,
      stringUtil: stringUtilMock,
      realtime: realtimeMock,
    };
  }

  it('creates an employee with sequential code, hashed password, and initial salary history', async () => {
    const { service, extended, stringUtil } = createDeps();
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    extended.employee.findFirst
      .mockResolvedValueOnce(null) // email check
      .mockResolvedValueOnce({ employeeCode: `EMP-${ym}-0007` }); // last code
    extended.employee.create.mockResolvedValue({
      id: 'emp-1',
      employeeCode: `EMP-${ym}-0008`,
      fullName: 'Nguyễn Văn A',
      email: 'nva@miva.vn',
      password: 'hashed-pw',
      hireDate: now,
    });

    const created = await service.createEmployee('admin-1', {
      fullName: 'Nguyễn Văn A',
      email: 'NVA@MIVA.VN',
      password: 'secret123',
      department: 'Phòng Vận chuyển & Giao nhận',
      position: 'Bưu tá',
      employmentType: EmploymentType.full_time,
      salary: 9000000,
      assignedOrderScope: 'assigned_orders',
    });

    expect(stringUtil.hash).toHaveBeenCalledWith('secret123');
    expect(created.employeeCode).toBe(`EMP-${ym}-0008`);
    expect('password' in created).toBe(false);
    expect(extended.employeeSalaryHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'emp-1',
          newSalary: 9000000,
          adminId: 'admin-1',
        }),
      }),
    );
  });

  it('records salary adjustment history and disconnects socket when employee is deactivated', async () => {
    const { service, extended, realtime } = createDeps();
    extended.employee.findUnique.mockResolvedValue({
      id: 'emp-2',
      salary: 8000000,
      hourlyRate: null,
      employmentType: EmploymentType.full_time,
    });
    extended.employee.update.mockResolvedValue({
      id: 'emp-2',
      fullName: 'Trần B',
      salary: 10000000,
      status: 'inactive',
      password: 'hidden',
    });

    const updated = await service.updateEmployee('admin-1', 'emp-2', {
      salary: 10000000,
      status: 'inactive',
      salaryAdjustmentReason: 'Tăng lương định kỳ',
    });

    expect(updated.status).toBe('inactive');
    expect(extended.employeeSalaryHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          oldSalary: 8000000,
          newSalary: 10000000,
          reason: 'Tăng lương định kỳ',
        }),
      }),
    );
    expect(realtime.disconnectUser).toHaveBeenCalledWith('emp-2');
  });

  it('merges DB order notifications and legacy JSON notifications sorted by newest first without duplicates', async () => {
    const { service, extended } = createDeps();
    extended.employee.findUnique.mockResolvedValue({
      permissions: {
        notifications: [
          {
            id: 'legacy-1',
            type: 'info',
            title: 'Thông báo nội bộ',
            content: 'Họp giao ban',
            isRead: false,
            createdAt: '2026-12-01T09:00:00.000Z',
          },
          {
            id: 'dup-id',
            type: 'info',
            title: 'Bản trùng',
            content: 'Bỏ qua',
            isRead: true,
            createdAt: '2026-12-01T08:00:00.000Z',
          },
        ],
      },
    });
    extended.notification.findMany.mockResolvedValue([
      {
        id: 'dup-id',
        type: 'order_update',
        title: 'Đơn mới #ORD-1',
        content: 'Bạn được phân công đơn #ORD-1',
        data: { orderId: 'o-1' },
        isRead: false,
        readAt: null,
        createdAt: new Date('2026-12-02T10:00:00.000Z'),
      },
    ]);

    const result = await service.getMyNotifications('emp-1');

    expect(result.list).toHaveLength(2);
    expect(result.list[0].id).toBe('dup-id');
    expect(result.unreadCount).toBe(2);
  });

  it('marks both DB and legacy notifications read in markAllNotificationsRead', async () => {
    const { service, extended, realtime } = createDeps();
    extended.employee.findUnique.mockResolvedValue({
      permissions: {
        notifications: [
          {
            id: 'legacy-1',
            type: 'info',
            title: 'A',
            content: 'B',
            isRead: false,
            createdAt: '2026-12-01T00:00:00.000Z',
          },
        ],
      },
    });
    extended.notification.updateMany.mockResolvedValue({ count: 3 });

    const res = await service.markAllNotificationsRead('emp-1');

    expect(res).toEqual({ success: true, count: 4 });
    expect(extended.employee.update).toHaveBeenCalledTimes(1);
    expect(realtime.emitToUser).toHaveBeenCalledWith(
      'emp-1',
      'notification:updated',
      { updatedCount: 4 },
    );
  });

  it('throws BadRequestException on invalid status and NotFoundException for unknown employee', async () => {
    const { service, extended } = createDeps();
    await expect(
      service.updateStatus('emp-1', 'deleted' as 'active'),
    ).rejects.toBeInstanceOf(BadRequestException);

    extended.employee.findUnique.mockResolvedValue(null);
    await expect(service.getEmployeeById('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
