import { Prisma, UserStatus } from '@prisma/client';
import { PrismaService } from '../config/database.config';
import { BadRequestException } from '../errors/http.error';
import type { UserRole } from '../types/auth.types';
import { computeVendorSubscriptionStatus } from '../utils/vendor-approval.util';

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

export class AccountDirectoryModel {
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

  // Tìm tài khoản trên cả 4 bảng (Admin, Client, Vendor, Employee) để middleware phân quyền kiểm tra trạng thái
  async resolveAccountForGuard(
    userId: string,
    roleHint?: UserRole,
  ): Promise<{ user: GuardAccountRecord | null; role: UserRole }> {
    const validHint =
      roleHint && GUARD_ROLES_ORDER.includes(roleHint) ? roleHint : undefined;

    // Ưu tiên tìm đúng bảng theo vai trò gợi ý trong JWT trước
    if (validHint) {
      const hit = await this.queryGuardAccountByRole(userId, validHint);
      if (hit) {
        // Trả về thông tin rút gọn (đã bỏ password) cùng vai trò khớp
        return { user: this.stripPassword(hit), role: validHint };
      }
    }

    // Nếu không thấy ở bảng gợi ý, quét lần lượt các bảng vai trò còn lại
    for (const candidateRole of GUARD_ROLES_ORDER) {
      if (candidateRole === validHint) continue;
      const found = await this.queryGuardAccountByRole(userId, candidateRole);
      if (found) {
        // Trả về tài khoản tìm thấy kèm vai trò thực tế
        return { user: this.stripPassword(found), role: candidateRole };
      }
    }

    // Trả về user = null nếu không tồn tại tài khoản ở bất kỳ bảng nào
    return { user: null, role: validHint ?? 'employee' };
  }

  // Lấy hồ sơ tóm tắt phục vụ API /auth/me và refresh-token (luôn loại bỏ trường password)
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
        // Trả về hồ sơ Admin (không gồm mật khẩu) hoặc null
        return admin ? this.stripPassword(admin) : null;
      }

      if (role === 'employee') {
        const emp = await this.db.employee.findUnique({
          where: { id: userId },
          select: EMPLOYEE_AUTH_SUMMARY_SELECT,
        });
        // Trả về hồ sơ Employee (không gồm mật khẩu) hoặc null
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
        // Trả về hồ sơ Client kèm địa chỉ giao hàng mặc định mới nhất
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
        // Trả về hồ sơ Vendor kèm trạng thái gói đăng ký (hết hạn / còn bao nhiêu ngày)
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

  // Kiểm tra an toàn trước khi khóa tài khoản Admin: cấm tự khóa mình và cấm khóa Admin cuối cùng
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

export { AccountDirectoryModel as AccountDirectoryService };
