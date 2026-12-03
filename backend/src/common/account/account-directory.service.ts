import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, UserStatus } from '@prisma/client';
import type { UserRole } from '../guards/access-control/access-control.const';
import { PrismaService } from '../prisma/prisma.service';
import { computeVendorSubscriptionStatus } from '../utils/vendor-approval/vendor-approval.util';

const GUARD_ROLES_ORDER: readonly UserRole[] = [
  'admin',
  'client',
  'vendor',
  'employee',
];

const GUARD_BASE_SELECT = {
  id: true,
  status: true,
  deletedAt: true,
} as const;

const GUARD_VENDOR_SELECT = {
  ...GUARD_BASE_SELECT,
  approvalStatus: true,
} as const;

const ADMIN_AUTH_SUMMARY_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  avatarUrl: true,
  department: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
} satisfies Prisma.AdminSelect;

const EMPLOYEE_AUTH_SUMMARY_SELECT = {
  id: true,
  employeeCode: true,
  fullName: true,
  email: true,
  phone: true,
  avatarUrl: true,
  dateOfBirth: true,
  gender: true,
  citizenId: true,
  address: true,
  department: true,
  position: true,
  employmentType: true,
  salary: true,
  hourlyRate: true,
  hireDate: true,
  status: true,
  assignedOrderScope: true,
  permissions: true,
  adminId: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
} satisfies Prisma.EmployeeSelect;

const CLIENT_AUTH_SUMMARY_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  avatarUrl: true,
  dateOfBirth: true,
  gender: true,
  loyaltyPoints: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  addresses: {
    where: { deletedAt: null },
    orderBy: [{ isDefault: 'desc' as const }, { createdAt: 'desc' as const }],
    take: 1,
    select: { addressLine: true },
  },
} satisfies Prisma.ClientSelect;

const VENDOR_AUTH_SUMMARY_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  avatarUrl: true,
  storeName: true,
  taxId: true,
  address: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  subscriptionPlan: true,
  subscriptionFee: true,
  subscriptionExpiresAt: true,
  commissionRate: true,
  approvalStatus: true,
  approvedAt: true,
  approvedBy: true,
  rejectedReason: true,
  renewalRequested: true,
  renewalPlan: true,
  renewalRequestedAt: true,
} satisfies Prisma.VendorSelect;

export interface GuardAccountRecord {
  id: string;
  status: UserStatus | string;
  deletedAt: Date | null;
  approvalStatus?: string | null;
}

export interface AccountAuthSummary {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: UserStatus | string;
  deletedAt: Date | null;
  approvalStatus?: string | null;
  [key: string]: unknown;
}

@Injectable()
export class AccountDirectoryService {
  constructor(private readonly prisma: PrismaService) {}

  private get db(): PrismaService['extended'] {
    return (
      this.prisma.extended ??
      (this.prisma as unknown as PrismaService['extended'])
    );
  }

  private async queryGuardAccountByRole(
    userId: string,
    role: UserRole,
  ): Promise<GuardAccountRecord | null> {
    if (role === 'vendor') {
      return this.db.vendor.findUnique({
        where: { id: userId },
        select: GUARD_VENDOR_SELECT,
      });
    }
    if (role === 'admin') {
      return this.db.admin.findUnique({
        where: { id: userId },
        select: GUARD_BASE_SELECT,
      });
    }
    if (role === 'client') {
      return this.db.client.findUnique({
        where: { id: userId },
        select: GUARD_BASE_SELECT,
      });
    }
    return this.db.employee.findUnique({
      where: { id: userId },
      select: GUARD_BASE_SELECT,
    });
  }

  private stripPassword<T extends object>(record: T): Omit<T, 'password'> {
    const copy = { ...record } as Record<string, unknown>;
    delete copy.password;
    return copy as Omit<T, 'password'>;
  }

  async resolveAccountForGuard(
    userId: string,
    roleHint?: UserRole,
  ): Promise<{ user: GuardAccountRecord | null; role: UserRole }> {
    const validHint =
      roleHint && GUARD_ROLES_ORDER.includes(roleHint) ? roleHint : undefined;

    if (validHint) {
      const hit = await this.queryGuardAccountByRole(userId, validHint);
      if (hit) {
        return { user: this.stripPassword(hit), role: validHint };
      }
    }

    for (const candidateRole of GUARD_ROLES_ORDER) {
      if (candidateRole === validHint) continue;
      const found = await this.queryGuardAccountByRole(userId, candidateRole);
      if (found) {
        return { user: this.stripPassword(found), role: candidateRole };
      }
    }

    return { user: null, role: validHint ?? 'employee' };
  }

  async getAccountAuthSummary(
    userId: string,
    role: UserRole | string,
  ): Promise<AccountAuthSummary | null> {
    try {
      if (role === 'admin') {
        const admin = await this.db.admin.findUnique({
          where: { id: userId },
          select: ADMIN_AUTH_SUMMARY_SELECT,
        });
        return admin ? this.stripPassword(admin) : null;
      }

      if (role === 'employee') {
        const emp = await this.db.employee.findUnique({
          where: { id: userId },
          select: EMPLOYEE_AUTH_SUMMARY_SELECT,
        });
        return emp ? this.stripPassword(emp) : null;
      }

      if (role === 'client') {
        const client = await this.db.client.findUnique({
          where: { id: userId },
          select: CLIENT_AUTH_SUMMARY_SELECT,
        });
        if (!client) return null;
        const { addresses, ...safeClient } = this.stripPassword(client);
        const fallbackAddress =
          'address' in safeClient && typeof safeClient.address === 'string'
            ? safeClient.address
            : null;
        return {
          ...safeClient,
          address: addresses?.[0]?.addressLine || fallbackAddress,
        };
      }

      if (role === 'vendor') {
        const vendor = await this.db.vendor.findUnique({
          where: { id: userId },
          select: VENDOR_AUTH_SUMMARY_SELECT,
        });
        if (!vendor) return null;
        const safeVendor = this.stripPassword(vendor);
        return {
          ...safeVendor,
          ...computeVendorSubscriptionStatus(safeVendor.subscriptionExpiresAt),
        };
      }
    } catch {
      return null;
    }

    return null;
  }

  async assertCanLockAdmin(
    targetId: string | undefined,
    actorId?: string,
  ): Promise<void> {
    if (!targetId) return;
    if (actorId && targetId === actorId) {
      throw new BadRequestException(
        'Không thể tự khóa tài khoản của chính mình',
      );
    }

    const remaining =
      typeof this.db.admin.count === 'function'
        ? await this.db.admin.count({
            where: {
              status: 'active',
              deletedAt: null,
              id: { not: targetId },
            },
          })
        : (
            await this.db.admin.findMany({
              where: { status: 'active' },
              select: { id: true },
            })
          ).filter((a) => a.id !== targetId).length;

    if (remaining === 0) {
      throw new BadRequestException(
        'Không thể khóa tài khoản quản trị viên đang hoạt động cuối cùng',
      );
    }
  }
}
