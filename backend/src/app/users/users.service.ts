import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Gender, Prisma, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AccountDirectoryService } from '../../common/account/account-directory.service';
import type { UserInfo } from '../../common/decorators/user.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { assertEmailAvailable } from '../../common/utils/account-email/account-email.util';
import {
  formatPaginatedList,
  normalizePagination,
} from '../../common/utils/paginaton-util/pagintion-util.service';
import { RealtimeService } from '../realtime/realtime.service';
import {
  ACCOUNT_ROLES_LIST,
  ADMIN_ACCOUNT_SELECT,
  type AccountRole,
  CLIENT_ACCOUNT_SELECT,
  EMPLOYEE_ACCOUNT_SELECT,
  VENDOR_ACCOUNT_SELECT,
  buildAccountSearchWhere,
  getAccountDelegate,
  mapAdminRecord,
  mapClientRecord,
  mapEmployeeRecord,
  mapVendorRecord,
  pickAllowedAccountFields,
  readOptionalString,
} from './users-account.helper';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private readonly fallbackDirectory: AccountDirectoryService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtime?: RealtimeService,
    @Optional() private readonly accountDirectory?: AccountDirectoryService,
  ) {
    this.fallbackDirectory = new AccountDirectoryService(this.prisma);
  }

  private get directory(): AccountDirectoryService {
    return this.accountDirectory ?? this.fallbackDirectory;
  }

  async getUsers(query: {
    page?: number;
    itemPerPage?: number;
    role?: string;
    search?: string;
    status?: string;
  }) {
    const { page, itemPerPage, skip } = normalizePagination(query);
    const search = query.search?.trim();
    const role = query.role?.toLowerCase();
    const status =
      query.status === 'active' || query.status === 'inactive'
        ? query.status
        : undefined;

    if (role === 'vendor') {
      let matchedVendorIds: string[] = [];
      if (search) {
        const hasVendorPrefix = /^VND-/i.test(search);
        const hex = search.replace(/^VND-?/i, '');
        if (
          /^[0-9a-fA-F-]{1,36}$/.test(hex) &&
          (hasVendorPrefix || hex.replace(/-/g, '').length >= 6)
        ) {
          try {
            const rawMatches: { id: string }[] = await this.prisma.extended
              .$queryRaw`
                SELECT id FROM "Vendor"
                WHERE id::text ILIKE ${`%${hex}%`}
                   OR ('VND-' || UPPER(SUBSTRING(id::text, 1, 8))) ILIKE ${`%${search}%`}
              `;
            matchedVendorIds = rawMatches.map((r) => r.id);
          } catch (error) {
            this.logger.warn(
              `Không thể tìm mã vendor bằng truy vấn mở rộng: ${(error as Error).message}`,
            );
          }
        }
      }

      const where = buildAccountSearchWhere<Prisma.VendorWhereInput>({
        search,
        status,
        searchFields: ['fullName', 'email', 'phone', 'storeName'],
        extraOr:
          matchedVendorIds.length > 0 ? [{ id: { in: matchedVendorIds } }] : [],
      });

      const [totalItems, list] = await Promise.all([
        this.prisma.extended.vendor.count({ where }),
        this.prisma.extended.vendor.findMany({
          where,
          skip,
          take: itemPerPage,
          orderBy: { createdAt: 'desc' },
          select: VENDOR_ACCOUNT_SELECT,
        }),
      ]);

      return formatPaginatedList(
        list.map((v) => mapVendorRecord(v)),
        totalItems,
        { page, itemPerPage },
      );
    }

    if (role === 'admin') {
      const where = buildAccountSearchWhere<Prisma.AdminWhereInput>({
        search,
        status,
        searchFields: ['fullName', 'email', 'phone'],
      });

      const [totalItems, list] = await Promise.all([
        this.prisma.extended.admin.count({ where }),
        this.prisma.extended.admin.findMany({
          where,
          skip,
          take: itemPerPage,
          orderBy: { createdAt: 'desc' },
          select: ADMIN_ACCOUNT_SELECT,
        }),
      ]);

      return formatPaginatedList(
        list.map((a) => mapAdminRecord(a)),
        totalItems,
        { page, itemPerPage },
      );
    }

    if (role === 'employee') {
      const where = buildAccountSearchWhere<Prisma.EmployeeWhereInput>({
        search,
        status,
        searchFields: ['fullName', 'email', 'employeeCode'],
      });

      const [totalItems, list] = await Promise.all([
        this.prisma.extended.employee.count({ where }),
        this.prisma.extended.employee.findMany({
          where,
          skip,
          take: itemPerPage,
          orderBy: { createdAt: 'desc' },
          select: EMPLOYEE_ACCOUNT_SELECT,
        }),
      ]);

      return formatPaginatedList(
        list.map((e) => mapEmployeeRecord(e)),
        totalItems,
        { page, itemPerPage },
      );
    }

    const where = buildAccountSearchWhere<Prisma.ClientWhereInput>({
      search,
      status,
      searchFields: ['fullName', 'email', 'phone'],
      extraWhere: { deletedAt: null },
    });

    const [totalItems, list] = await Promise.all([
      this.prisma.extended.client.count({ where }),
      this.prisma.extended.client.findMany({
        where,
        skip,
        take: itemPerPage,
        orderBy: { createdAt: 'desc' },
        select: CLIENT_ACCOUNT_SELECT,
      }),
    ]);

    return formatPaginatedList(
      list.map((c) => mapClientRecord(c)),
      totalItems,
      { page, itemPerPage },
    );
  }

  async createUser(rawData: object) {
    const data = rawData as Record<string, unknown>;
    const email = (readOptionalString(data, 'email') ?? '')
      .trim()
      .toLowerCase();
    const fullName = (readOptionalString(data, 'fullName') ?? '').trim();
    if (!fullName || !email) {
      throw new BadRequestException('Họ tên và Email là bắt buộc');
    }

    await assertEmailAvailable(this.prisma.extended, email);

    const rawPassword =
      readOptionalString(data, 'password')?.trim() ||
      `Miva@${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    const hashedPassword = await bcrypt.hash(rawPassword, 10);
    const roleInput = (
      readOptionalString(data, 'role') ?? 'customer'
    ).toLowerCase();
    const status: UserStatus =
      data.status === 'inactive' ? UserStatus.inactive : UserStatus.active;
    const phone = readOptionalString(data, 'phone')?.trim() || null;
    const avatarUrl = readOptionalString(data, 'avatarUrl')?.trim() || null;
    const address = readOptionalString(data, 'address')?.trim() || null;

    if (roleInput === 'vendor' || roleInput === 'seller') {
      const createdVendor = await this.prisma.extended.vendor.create({
        data: {
          fullName,
          email,
          password: hashedPassword,
          phone,
          avatarUrl,
          storeName: readOptionalString(data, 'storeName')?.trim() || fullName,
          taxId: readOptionalString(data, 'taxId')?.trim() || null,
          address,
          status,
          approvalStatus: 'approved',
          approvedAt: new Date(),
        },
        select: VENDOR_ACCOUNT_SELECT,
      });
      return mapVendorRecord(createdVendor);
    }

    if (roleInput === 'admin') {
      const createdAdmin = await this.prisma.extended.admin.create({
        data: {
          fullName,
          email,
          password: hashedPassword,
          phone,
          avatarUrl,
          department: readOptionalString(data, 'department')?.trim() || null,
          status,
        },
        select: ADMIN_ACCOUNT_SELECT,
      });
      return mapAdminRecord(createdAdmin);
    }

    if (roleInput === 'employee' || roleInput === 'staff') {
      const empCount = await this.prisma.extended.employee.count();
      const employeeCode =
        readOptionalString(data, 'employeeCode')?.trim() ||
        `EMP${String(empCount + 1).padStart(4, '0')}`;
      const hireDateRaw = readOptionalString(data, 'hireDate');
      const createdEmployee = await this.prisma.extended.employee.create({
        data: {
          employeeCode,
          fullName,
          email,
          password: hashedPassword,
          phone,
          avatarUrl,
          address,
          department:
            readOptionalString(data, 'department')?.trim() ||
            'Bộ phận Điều phối & Liên kết Vendor',
          position:
            readOptionalString(data, 'position')?.trim() ||
            'Nhân viên vận hành',
          hireDate: hireDateRaw ? new Date(hireDateRaw) : new Date(),
          status,
        },
        select: EMPLOYEE_ACCOUNT_SELECT,
      });
      return mapEmployeeRecord(createdEmployee);
    }

    const dobRaw = readOptionalString(data, 'dateOfBirth')?.trim();
    const dob = dobRaw
      ? new Date(`${dobRaw.slice(0, 10)}T00:00:00.000Z`)
      : null;
    const genderRaw = readOptionalString(data, 'gender');
    const gender =
      genderRaw && Object.values(Gender).includes(genderRaw as Gender)
        ? (genderRaw as Gender)
        : null;

    const createdClient = await this.prisma.extended.client.create({
      data: {
        fullName,
        email,
        password: hashedPassword,
        phone,
        avatarUrl,
        gender,
        dateOfBirth: dob,
        status,
      },
      select: CLIENT_ACCOUNT_SELECT,
    });

    if (address) {
      await this.syncClientDefaultAddress(
        createdClient.id,
        createdClient.fullName,
        createdClient.phone,
        address,
      );
      return this.getUser(createdClient.id);
    }

    return mapClientRecord(createdClient);
  }

  async getUser(id: string) {
    const [client, vendor, admin, employee] = await Promise.all([
      this.prisma.extended.client.findUnique({
        where: { id },
        select: CLIENT_ACCOUNT_SELECT,
      }),
      this.prisma.extended.vendor.findUnique({
        where: { id },
        select: VENDOR_ACCOUNT_SELECT,
      }),
      this.prisma.extended.admin.findUnique({
        where: { id },
        select: ADMIN_ACCOUNT_SELECT,
      }),
      this.prisma.extended.employee.findUnique({
        where: { id },
        select: EMPLOYEE_ACCOUNT_SELECT,
      }),
    ]);

    if (client) return mapClientRecord(client);
    if (vendor) return mapVendorRecord(vendor);
    if (admin) return mapAdminRecord(admin);
    if (employee) return mapEmployeeRecord(employee);

    throw new NotFoundException('Người dùng không tồn tại');
  }

  async updateUser(id: string, rawData: object, currentUser?: UserInfo) {
    const data = (rawData ?? {}) as Record<string, unknown>;
    const {
      role: _r,
      password: _p,
      id: _i,
      deletedAt: _d,
      address,
      ...rawUpdateData
    } = data ?? {};

    const updateData: Record<string, unknown> = { ...rawUpdateData };
    if (typeof updateData.dateOfBirth === 'string') {
      updateData.dateOfBirth = new Date(
        `${updateData.dateOfBirth}T00:00:00.000Z`,
      );
    }
    if (typeof updateData.email === 'string') {
      updateData.email = updateData.email.trim().toLowerCase();
    }

    const foundByRole = await Promise.all(
      ACCOUNT_ROLES_LIST.map(async (role) => {
        const delegate = getAccountDelegate(this.prisma, role);
        const existing = await delegate.findUnique({
          where: { id },
          select: { id: true, deletedAt: true },
        });
        return existing ? { role, delegate, existing } : null;
      }),
    );

    const matched = foundByRole.find(Boolean);
    if (!matched) {
      throw new NotFoundException('Người dùng không tồn tại');
    }

    const { role, delegate, existing } = matched;
    const sourceWithAddress =
      (role === 'employee' || role === 'vendor') && address !== undefined
        ? { ...updateData, address }
        : updateData;

    const roleData = pickAllowedAccountFields(role, sourceWithAddress);
    const nextStatus =
      typeof roleData.status === 'string' ? roleData.status : undefined;
    await this.assertCanChangeStatus(id, role, nextStatus, currentUser);

    if (typeof roleData.email === 'string') {
      await assertEmailAvailable(this.prisma.extended, roleData.email, {
        role,
        id,
      });
    }
    if (roleData.status && existing.deletedAt) {
      roleData.deletedAt = null;
    }

    const updated = await delegate.update({
      where: { id },
      data: roleData,
      omit: { password: true },
    });

    if (role === 'client' && address !== undefined) {
      await this.syncClientDefaultAddress(
        id,
        typeof updated.fullName === 'string' ? updated.fullName : '',
        typeof updated.phone === 'string' ? updated.phone : null,
        typeof address === 'string' ? address : null,
      );
    }

    if (roleData.status === 'inactive') {
      this.realtime?.disconnectUser(id);
    }

    const { password: _, ...rest } = updated;
    return rest;
  }

  async updateUserStatus(
    id: string,
    status: 'active' | 'inactive',
    currentUser?: UserInfo,
  ) {
    if (status !== 'active' && status !== 'inactive') {
      throw new BadRequestException(
        'Trạng thái tài khoản chỉ được là active hoặc inactive',
      );
    }
    return this.updateUser(id, { status }, currentUser);
  }

  async deleteUser(id: string, currentUser?: UserInfo) {
    const foundByRole = await Promise.all(
      ACCOUNT_ROLES_LIST.map(async (role) => {
        const delegate = getAccountDelegate(this.prisma, role);
        const existing = await delegate.findUnique({
          where: { id },
          select: { id: true },
        });
        return existing ? { role, delegate } : null;
      }),
    );

    const matched = foundByRole.find(Boolean);
    if (!matched) {
      throw new NotFoundException('Người dùng không tồn tại');
    }

    const { role, delegate } = matched;
    await this.assertCanChangeStatus(
      id,
      role,
      UserStatus.inactive,
      currentUser,
    );
    const updated = await delegate.update({
      where: { id },
      omit: { password: true },
      data: {
        status: UserStatus.inactive,
        deletedAt: new Date(),
      },
    });
    this.realtime?.disconnectUser(id);
    const { password: _, ...rest } = updated;
    return rest;
  }

  private async assertCanChangeStatus(
    id: string,
    targetRole: AccountRole,
    nextStatus: string | undefined,
    currentUser?: UserInfo,
  ) {
    if (nextStatus !== 'inactive') return;

    if (currentUser?.userID && id === currentUser.userID) {
      throw new BadRequestException(
        'Không thể tự khóa tài khoản của chính mình',
      );
    }

    if (targetRole === 'admin') {
      await this.directory.assertCanLockAdmin(id, currentUser?.userID);
    }
  }

  private async syncClientDefaultAddress(
    clientId: string,
    fullName: string,
    phone: string | null,
    address: string | null,
  ) {
    if (!this.prisma.extended.clientAddress) return;
    const trimmed = address ? String(address).trim() : '';
    if (!trimmed) return;

    const existingDefault = await this.prisma.extended.clientAddress.findFirst({
      where: { clientId, isDefault: true, deletedAt: null },
    });

    if (existingDefault) {
      await this.prisma.extended.clientAddress.update({
        where: { id: existingDefault.id },
        data: { addressLine: trimmed },
      });
    } else {
      await this.prisma.extended.clientAddress.create({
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
}
