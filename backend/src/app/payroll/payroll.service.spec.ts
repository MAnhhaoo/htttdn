import { EmploymentType, PayrollStatus } from '@prisma/client';
import { PayrollService } from './payroll.service';

describe('PayrollService Audit Regression Suite', () => {
  function setup() {
    const prisma = {
      employee: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      employeeAttendance: {
        findMany: jest.fn(),
        upsert: jest.fn().mockImplementation(({ create }) => create),
      },
      employeePayroll: {
        findMany: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        upsert: jest.fn().mockImplementation(({ create }) => create),
      },
    };
    Object.assign(prisma, { extended: prisma });
    const service = new PayrollService(prisma as any);
    return { service, prisma };
  }

  it('preserves approved payslips, retains manual bonus on draft payslips, and does not pay 88h when part-time has 0 attendance', async () => {
    const { service, prisma } = setup();
    prisma.employee.findMany.mockResolvedValue([
      {
        id: 'emp-approved',
        employmentType: EmploymentType.full_time,
        salary: 12000000,
      },
      {
        id: 'emp-parttime-zero',
        employmentType: EmploymentType.part_time,
        hourlyRate: 40000,
      },
    ]);
    prisma.employeeAttendance.findMany.mockResolvedValue([]);
    prisma.employeePayroll.findMany.mockResolvedValue([
      {
        id: 'pay-1',
        employeeId: 'emp-approved',
        status: PayrollStatus.approved,
        bonus: 1500000,
        allowances: 500000,
      },
      {
        id: 'pay-2',
        employeeId: 'emp-parttime-zero',
        status: PayrollStatus.draft,
        bonus: 250000,
        allowances: 200000,
      },
    ]);
    prisma.employeePayroll.findUniqueOrThrow.mockResolvedValue({
      id: 'pay-1',
      employeeId: 'emp-approved',
      status: PayrollStatus.approved,
      bonus: 1500000,
    });

    await service.calculateMonthlyPayroll({ month: 11, year: 2026 });

    // Approved payslip was NOT overwritten via upsert
    expect(prisma.employeePayroll.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.employeePayroll.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          employeeId_month_year: {
            employeeId: 'emp-parttime-zero',
            month: 11,
            year: 2026,
          },
        },
        update: expect.objectContaining({
          totalHours: 0,
          bonus: 250000,
          allowances: 200000,
          netSalary: 450000,
        }),
      }),
    );
  });

  it('sets hoursWorked to 0 when recording an absent attendance entry', async () => {
    const { service, prisma } = setup();
    prisma.employee.findUnique.mockResolvedValue({
      id: 'emp-1',
      status: 'active',
      permissions: {},
    });

    await service.recordAttendance({
      employeeId: 'emp-1',
      date: '2026-11-25',
      status: 'absent',
    } as any);

    expect(prisma.employeeAttendance.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          status: 'absent',
          hoursWorked: 0,
        }),
      }),
    );
  });
});
