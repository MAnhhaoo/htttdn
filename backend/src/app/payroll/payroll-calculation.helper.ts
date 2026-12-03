import {
  AttendanceStatus,
  EmploymentType,
  PayrollStatus,
  Prisma,
} from '@prisma/client';
import type { RecordAttendanceDto } from './dto/payroll.dto';

export interface PayrollEmployeeInput {
  id: string;
  employmentType: EmploymentType;
  salary: Prisma.Decimal | number | null;
  hourlyRate: Prisma.Decimal | number | null;
}

export interface AttendanceSummaryRow {
  employeeId: string;
  hoursWorked: Prisma.Decimal | number | null;
  status: string;
}

export interface ExistingPayrollSummary {
  id: string;
  employeeId: string;
  status: PayrollStatus;
  allowances: Prisma.Decimal | number | null;
  bonus: Prisma.Decimal | number | null;
}

export interface ComputedPayrollMetrics {
  baseSalary: number;
  hourlyRate: number | null;
  totalHours: number;
  allowances: number;
  deductions: number;
  bonus: number;
  netSalary: number;
  notes: string;
}

interface EmployeeScheduleConfig {
  shiftStart?: string;
  shiftEnd?: string;
  shiftHours?: number | string;
}

export function extractEmployeeSchedule(
  permissions: Prisma.JsonValue | null | undefined,
): EmployeeScheduleConfig {
  if (
    !permissions ||
    typeof permissions !== 'object' ||
    Array.isArray(permissions)
  ) {
    return {};
  }
  const schedule = (permissions as Record<string, unknown>).schedule;
  if (!schedule || typeof schedule !== 'object' || Array.isArray(schedule)) {
    return {};
  }
  const s = schedule as Record<string, unknown>;
  return {
    shiftStart: typeof s.shiftStart === 'string' ? s.shiftStart : undefined,
    shiftEnd: typeof s.shiftEnd === 'string' ? s.shiftEnd : undefined,
    shiftHours:
      typeof s.shiftHours === 'number' || typeof s.shiftHours === 'string'
        ? s.shiftHours
        : undefined,
  };
}

export function groupAttendancesByEmployee(
  rows: AttendanceSummaryRow[],
): Map<string, AttendanceSummaryRow[]> {
  const map = new Map<string, AttendanceSummaryRow[]>();
  for (const att of rows) {
    let bucket = map.get(att.employeeId);
    if (!bucket) {
      bucket = [];
      map.set(att.employeeId, bucket);
    }
    bucket.push(att);
  }
  return map;
}

export function computeEmployeeMonthlyPayroll(params: {
  emp: PayrollEmployeeInput;
  existing?: ExistingPayrollSummary;
  attendances: AttendanceSummaryRow[];
  month: number;
  year: number;
}): ComputedPayrollMetrics {
  const { emp, existing, attendances, month, year } = params;
  const isFullTime = emp.employmentType === EmploymentType.full_time;
  const allowances =
    existing !== undefined
      ? Number(existing.allowances || 0)
      : isFullTime
        ? 500000
        : 200000;
  const bonus = existing !== undefined ? Number(existing.bonus || 0) : 0;

  const recordedHours = attendances.reduce(
    (sum, a) =>
      a.status === 'absent' ? sum : sum + Number(a.hoursWorked || 0),
    0,
  );

  if (isFullTime) {
    const baseSalary = Number(emp.salary || 0);
    const hourlyEquivalent = baseSalary > 0 ? baseSalary / 26 / 8 : 0;
    let totalMissingHours = 0;

    for (const att of attendances) {
      if (att.status === 'absent') {
        totalMissingHours += 8;
        continue;
      }
      const worked = Number(att.hoursWorked || 0);
      if (att.status === 'late' || worked < 8) {
        totalMissingHours += Math.max(0, 8 - worked);
      }
    }

    let deductions = 0;
    let lateSummaryNote = '';
    if (totalMissingHours > 0 && hourlyEquivalent > 0) {
      const lateDeduction = Math.round(totalMissingHours * hourlyEquivalent);
      deductions += lateDeduction;
      lateSummaryNote = ` (Trừ ${totalMissingHours.toFixed(1)}h vắng/trễ/thiếu giờ: -${lateDeduction.toLocaleString('vi-VN')} đ)`;
    }

    const netSalary = Math.max(0, baseSalary + allowances - deductions + bonus);
    return {
      baseSalary,
      hourlyRate: null,
      totalHours: recordedHours,
      allowances,
      deductions,
      bonus,
      netSalary,
      notes: `Bảng tính lương tháng ${month}/${year}${lateSummaryNote}`,
    };
  }

  const hourlyRate = Number(emp.hourlyRate || 35000);
  const netSalary = Math.max(
    0,
    Math.round(recordedHours * hourlyRate) + allowances + bonus,
  );
  return {
    baseSalary: 0,
    hourlyRate,
    totalHours: recordedHours,
    allowances,
    deductions: 0,
    bonus,
    netSalary,
    notes: `Bảng tính lương tháng ${month}/${year}`,
  };
}

export function resolveAttendanceMetrics(
  dto: RecordAttendanceDto,
  schedule: EmployeeScheduleConfig,
): {
  status: AttendanceStatus;
  hoursWorked: number | undefined;
  note: string | null;
} {
  const shiftStart = dto.shiftStart || schedule.shiftStart || '08:30';
  const shiftEnd = dto.shiftEnd || schedule.shiftEnd || '16:30';
  const standardHours = Number(schedule.shiftHours || 8);

  let status: AttendanceStatus = dto.status ?? AttendanceStatus.present;
  let hoursWorked = dto.hoursWorked ?? undefined;
  let note = dto.note || null;

  if (dto.checkIn) {
    const checkInDate = new Date(dto.checkIn);
    const [startH, startM] = shiftStart
      .split(':')
      .map((v) => parseInt(v, 10) || 0);
    const [endH, endM] = shiftEnd.split(':').map((v) => parseInt(v, 10) || 0);

    const scheduledStartDate = new Date(checkInDate);
    scheduledStartDate.setHours(startH, startM, 0, 0);

    const scheduledEndDate = new Date(checkInDate);
    scheduledEndDate.setHours(endH, endM, 0, 0);

    if (checkInDate.getTime() > scheduledStartDate.getTime() + 5 * 60 * 1000) {
      status = AttendanceStatus.late;
      const lateMins = Math.round(
        (checkInDate.getTime() - scheduledStartDate.getTime()) / (60 * 1000),
      );
      const lateHours = Number((lateMins / 60).toFixed(2));

      if (hoursWorked === undefined) {
        const remainingMs = Math.max(
          0,
          scheduledEndDate.getTime() - checkInDate.getTime(),
        );
        const calculatedHours = Number(
          (remainingMs / (1000 * 60 * 60)).toFixed(2),
        );
        hoursWorked = Math.min(standardHours, calculatedHours);
      }

      const reason = dto.lateReason ? ` - Lý do: ${dto.lateReason}` : '';
      const extraNote = dto.note ? ` | ${dto.note}` : '';
      note =
        `[Ca ${shiftStart}-${shiftEnd}] Trễ ${lateMins}p (${lateHours}h)${reason}${extraNote}`.slice(
          0,
          500,
        );
    } else {
      if (hoursWorked === undefined) {
        hoursWorked = standardHours;
      }
      if (!note) {
        note = `[Ca ${shiftStart}-${shiftEnd}] Đúng giờ (${hoursWorked}h)`;
      }
    }
  } else if (status === AttendanceStatus.absent) {
    hoursWorked = 0;
  } else if (hoursWorked === undefined) {
    hoursWorked = standardHours;
  }

  return { status, hoursWorked, note };
}
