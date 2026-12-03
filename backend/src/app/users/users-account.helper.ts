import { BadRequestException } from '@nestjs/common';
import { Prisma, UserStatus } from '@prisma/client';
import type { AccountDirectoryService } from '../../common/account/account-directory.service';
import type { UserInfo } from '../../common/decorators/user.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';

export type AccountRole = 'client' | 'vendor' | 'employee' | 'admin';

export const ACCOUNT_ROLES_LIST: readonly AccountRole[] = [
  'client',
  'vendor',
  'employee',
  'admin',
];

const COMMON_ALLOWED_FIELDS = [
  'fullName',
  'email',
  'phone',
  'avatarUrl',
  'status',
] as const;

export const ROLE_ALLOWED_FIELDS: Record<AccountRole, readonly string[]> = {
  client: [...COMMON_ALLOWED_FIELDS, 'dateOfBirth', 'gender'],
  vendor: [...COMMON_ALLOWED_FIELDS, 'storeName', 'taxId', 'address'],
  employee: [...COMMON_ALLOWED_FIELDS, 'dateOfBirth', 'gender', 'address'],
  admin: [...COMMON_ALLOWED_FIELDS, 'department'],
};

export const CLIENT_ACCOUNT_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  avatarUrl: true,
  gender: true,
  dateOfBirth: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  addresses: {
    where: { deletedAt: null },
    orderBy: [{ isDefault: 'desc' as const }, { createdAt: 'desc' as const }],
    take: 1,
    select: {
      addressLine: true,
      ward: true,
      district: true,
      province: true,
      isDefault: true,
    },
  },
} satisfies Prisma.ClientSelect;

export const VENDOR_ACCOUNT_SELECT = {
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
} satisfies Prisma.VendorSelect;

export const ADMIN_ACCOUNT_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  avatarUrl: true,
  status: true,
  createdAt: true,
} satisfies Prisma.AdminSelect;

export const EMPLOYEE_ACCOUNT_SELECT = {
  id: true,
  employeeCode: true,
  fullName: true,
  email: true,
  phone: true,
  avatarUrl: true,
  address: true,
  department: true,
  position: true,
  status: true,
  createdAt: true,
} satisfies Prisma.EmployeeSelect;

export interface AccountDelegate {
  findUnique(args: {
    where: { id: string };
    select: { id: true; deletedAt?: true };
  }): Promise<{ id: string; deletedAt?: Date | null } | null>;
  update(args: {
    where: { id: string };
    data: Record<string, unknown>;
    omit?: { password: true };
  }): Promise<
    Record<string, unknown> & {
      fullName?: string;
      phone?: string | null;
      password?: string;
    }
  >;
}

export function getAccountDelegate(
  prisma: PrismaService,
  role: AccountRole,
): AccountDelegate {
  const map: Record<AccountRole, unknown> = {
    client: prisma.extended.client,
    vendor: prisma.extended.vendor,
    employee: prisma.extended.employee,
    admin: prisma.extended.admin,
  };
  return map[role] as AccountDelegate;
}

export function formatAccountCode(prefix: string, id: string): string {
  return `${prefix}-${id.slice(0, 8).toUpperCase()}`;
}

export function formatClientAddress(
  addresses?: Array<{
    addressLine: string;
    ward?: string | null;
    district?: string | null;
    province?: string | null;
    isDefault?: boolean;
  }>,
): string {
  if (!addresses?.length) return '';
  const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
  return [
    defaultAddr.addressLine,
    defaultAddr.ward,
    defaultAddr.district,
    defaultAddr.province,
  ]
    .filter(Boolean)
    .join(', ');
}

export function buildAccountSearchWhere<
  TWhere = Record<string, unknown>,
>(params: {
  search?: string;
  status?: UserStatus;
  searchFields: string[];
  extraOr?: Record<string, unknown>[];
  extraWhere?: Record<string, unknown>;
}): TWhere {
  const {
    search,
    status,
    searchFields,
    extraOr = [],
    extraWhere = {},
  } = params;
  return {
    ...extraWhere,
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            ...searchFields.map((field) => ({
              [field]: { contains: search, mode: 'insensitive' as const },
            })),
            ...extraOr,
          ],
        }
      : {}),
  } as TWhere;
}

export function mapVendorRecord(
  v: Prisma.VendorGetPayload<{ select: typeof VENDOR_ACCOUNT_SELECT }>,
) {
  const code = formatAccountCode('VND', v.id);
  return {
    ...v,
    userCode: code,
    vendorCode: code,
    storeCode: code,
    role: 'vendor',
    address: v.address || v.storeName || '',
  };
}

export function mapAdminRecord(
  a: Prisma.AdminGetPayload<{ select: typeof ADMIN_ACCOUNT_SELECT }>,
) {
  return {
    ...a,
    userCode: formatAccountCode('ADM', a.id),
    role: 'admin',
    address: '',
  };
}

export function mapEmployeeRecord(
  e: Prisma.EmployeeGetPayload<{ select: typeof EMPLOYEE_ACCOUNT_SELECT }>,
) {
  return {
    ...e,
    userCode: e.employeeCode || formatAccountCode('EMP', e.id),
    role: 'employee',
  };
}

export function mapClientRecord(
  c: Prisma.ClientGetPayload<{ select: typeof CLIENT_ACCOUNT_SELECT }>,
) {
  const code = formatAccountCode('CUS', c.id);
  return {
    id: c.id,
    userCode: code,
    clientCode: code,
    fullName: c.fullName,
    email: c.email,
    phone: c.phone,
    avatarUrl: c.avatarUrl,
    gender: c.gender,
    dateOfBirth: c.dateOfBirth,
    status: c.status,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    address: formatClientAddress(c.addresses),
    role: 'customer',
  };
}

export function pickAllowedAccountFields(
  role: AccountRole,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const allowed = ROLE_ALLOWED_FIELDS[role];
  const invalid = Object.entries(source)
    .filter(
      ([key, value]) =>
        !allowed.includes(key) && value !== undefined && value !== null,
    )
    .map(([key]) => key);
  if (invalid.length > 0) {
    throw new BadRequestException(
      `Dữ liệu cập nhật chứa trường không hợp lệ: ${invalid.join(', ')}`,
    );
  }
  return Object.fromEntries(
    Object.entries(source).filter(
      ([key, value]) => allowed.includes(key) && value !== undefined,
    ),
  );
}

export function readOptionalString(
  source: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = source[key];
  return typeof value === 'string' ? value : undefined;
}

export async function assertCanChangeAccountStatus(
  directory: AccountDirectoryService,
  id: string,
  targetRole: AccountRole,
  nextStatus: string | undefined,
  currentUser?: UserInfo,
) {
  if (nextStatus !== 'inactive') return;

  if (currentUser?.userID && id === currentUser.userID) {
    throw new BadRequestException('Không thể tự khóa tài khoản của chính mình');
  }

  if (targetRole === 'admin') {
    await directory.assertCanLockAdmin(id, currentUser?.userID);
  }
}

export async function syncClientDefaultAddress(
  prisma: PrismaService,
  clientId: string,
  fullName: string,
  phone: string | null,
  address: string | null,
) {
  if (!prisma.extended.clientAddress) return;
  const trimmed = address ? String(address).trim() : '';
  if (!trimmed) return;

  const existingDefault = await prisma.extended.clientAddress.findFirst({
    where: { clientId, isDefault: true, deletedAt: null },
  });

  if (existingDefault) {
    await prisma.extended.clientAddress.update({
      where: { id: existingDefault.id },
      data: { addressLine: trimmed },
    });
  } else {
    await prisma.extended.clientAddress.create({
      data: {
        clientId,
        receiverName: fullName,
        phone: phone || '',
        addressLine: trimmed,
        isDefault: true,
      },
    });
  }
}
