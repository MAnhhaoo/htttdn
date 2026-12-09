import { AppLogger as Logger } from '../../config/logger.config';
import {
  BadRequestException,
  NotFoundException,
} from '../../errors/http.error';
import { Gender, Prisma, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AccountDirectoryService } from '../../models/account-directory.model';
import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import { assertEmailAvailable } from '../../utils/account-email.util';
import {
  formatPaginatedList,
  normalizePagination,
} from '../../utils/pagination.util';
import { RealtimeService } from '../../realtime/realtime.service';
import {
  ACCOUNT_ROLES_LIST,
  ADMIN_ACCOUNT_SELECT,
  type AccountRole,
  CLIENT_ACCOUNT_SELECT,
  EMPLOYEE_ACCOUNT_SELECT,
  VENDOR_ACCOUNT_SELECT,
  assertCanChangeAccountStatus,
  buildAccountSearchWhere,
  getAccountDelegate,
  mapAdminRecord,
  mapClientRecord,
  mapEmployeeRecord,
  mapVendorRecord,
  pickAllowedAccountFields,
  readOptionalString,
  syncClientDefaultAddress,
} from './users-account.helper';

// Service quản lý hợp nhất toàn bộ tài khoản người dùng (client, vendor, employee, admin)
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private readonly fallbackDirectory: AccountDirectoryService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime?: RealtimeService,
    private readonly accountDirectory?: AccountDirectoryService,
  ) {
    this.fallbackDirectory = new AccountDirectoryService(this.prisma);
  }

  // Lấy instance AccountDirectoryService dùng để tra cứu và kiểm tra quy tắc tài khoản
  private get directory(): AccountDirectoryService {
    // Trả về directory được inject hoặc instance dự phòng nội bộ
    return this.accountDirectory ?? this.fallbackDirectory;
  }

  // Lấy danh sách tài khoản theo vai trò (client/vendor/admin/employee) có phân trang, tìm kiếm và lọc trạng thái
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

    // Nhánh 1: truy vấn danh sách vendor (hỗ trợ tìm thêm theo mã ngắn VND-xxxxxxxx)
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

      // Trả về danh sách vendor phân trang đã chuẩn hóa theo format thống nhất
      return formatPaginatedList(
        list.map((v) => mapVendorRecord(v)),
        totalItems,
        { page, itemPerPage },
      );
    }

    // Nhánh 2: truy vấn danh sách quản trị viên (admin)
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

      // Trả về danh sách admin phân trang đã chuẩn hóa
      return formatPaginatedList(
        list.map((a) => mapAdminRecord(a)),
        totalItems,
        { page, itemPerPage },
      );
    }

    // Nhánh 3: truy vấn danh sách nhân viên nội bộ (employee)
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

      // Trả về danh sách nhân viên phân trang đã chuẩn hóa
      return formatPaginatedList(
        list.map((e) => mapEmployeeRecord(e)),
        totalItems,
        { page, itemPerPage },
      );
    }

    // Nhánh mặc định: truy vấn danh sách khách hàng (client)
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

    // Trả về danh sách khách hàng phân trang đã chuẩn hóa
    return formatPaginatedList(
      list.map((c) => mapClientRecord(c)),
      totalItems,
      { page, itemPerPage },
    );
  }

  // Tạo tài khoản người dùng mới (phân nhánh theo role: vendor, admin, employee hoặc client)
  async createUser(rawData: object) {
    const data = rawData as Record<string, unknown>;
    const email = (readOptionalString(data, 'email') ?? '')
      .trim()
      .toLowerCase();
    const fullName = (readOptionalString(data, 'fullName') ?? '').trim();
    if (!fullName || !email) {
      throw new BadRequestException('Họ tên và Email là bắt buộc');
    }

    // Đảm bảo email chưa tồn tại ở bất kỳ bảng tài khoản nào
    await assertEmailAvailable(this.prisma.extended, email);

    // Nếu không truyền mật khẩu thì tự sinh mật khẩu ngẫu nhiên và mã hóa bằng bcrypt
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
      // Trả về tài khoản vendor vừa tạo đã định dạng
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
      // Trả về tài khoản admin vừa tạo đã định dạng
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
      // Trả về tài khoản nhân viên vừa tạo đã định dạng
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

    // Nếu có nhập địa chỉ ban đầu thì tạo luôn địa chỉ mặc định cho khách hàng
    if (address) {
      await syncClientDefaultAddress(
        this.prisma,
        createdClient.id,
        createdClient.fullName,
        createdClient.phone,
        address,
      );
      // Trả về hồ sơ khách hàng đầy đủ kèm địa chỉ mặc định vừa đồng bộ
      return this.getUser(createdClient.id);
    }

    // Trả về tài khoản khách hàng vừa tạo đã định dạng
    return mapClientRecord(createdClient);
  }

  // Tìm và trả về thông tin chi tiết một tài khoản bất kỳ theo id (tra cứu song song cả 4 bảng vai trò)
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

    // Trả về bản ghi tài khoản đã chuẩn hóa theo đúng loại vai trò tìm thấy
    if (client) {
      const [addresses, recentOrders, orderStats, completedOrders, cancelledOrders, reviewsCount] =
        await Promise.all([
          this.prisma.extended.clientAddress.findMany({
            where: { clientId: client.id, deletedAt: null },
            orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
            select: {
              id: true,
              label: true,
              receiverName: true,
              phone: true,
              addressLine: true,
              ward: true,
              district: true,
              province: true,
              isDefault: true,
            },
          }),
          this.prisma.extended.order.findMany({
            where: { clientId: client.id },
            orderBy: { createdAt: 'desc' },
            take: 15,
            select: {
              id: true,
              orderCode: true,
              status: true,
              totalAmount: true,
              createdAt: true,
              payment: { select: { method: true, status: true } },
              _count: { select: { details: true } },
            },
          }),
          this.prisma.extended.order.aggregate({
            where: { clientId: client.id },
            _count: { _all: true },
          }),
          this.prisma.extended.order.aggregate({
            where: {
              clientId: client.id,
              status: 'completed',
              OR: [
                { payment: null },
                { payment: { status: { not: 'refunded' } } },
              ],
            },
            _count: { _all: true },
            _sum: { totalAmount: true },
          }),
          this.prisma.extended.order.count({
            where: {
              clientId: client.id,
              status: 'cancelled',
            },
          }),
          this.prisma.extended.review.count({
            where: { clientId: client.id, deletedAt: null },
          }),
        ]);

      return {
        ...mapClientRecord(client),
        addresses,
        recentOrders: recentOrders.map((o) => ({
          id: o.id,
          orderCode: o.orderCode,
          status: o.status,
          totalAmount: Number(o.totalAmount || 0),
          createdAt: o.createdAt,
          paymentMethod: o.payment?.method || null,
          paymentStatus: o.payment?.status || null,
          itemCount: o._count?.details || 0,
        })),
        stats: {
          totalOrders: orderStats._count._all || 0,
          completedOrders: completedOrders._count._all || 0,
          cancelledOrders: cancelledOrders || 0,
          totalSpent: Number(completedOrders._sum.totalAmount || 0),
          reviewsCount: reviewsCount || 0,
        },
      };
    }
    if (vendor) return mapVendorRecord(vendor);
    if (admin) return mapAdminRecord(admin);
    if (employee) return mapEmployeeRecord(employee);

    throw new NotFoundException('Người dùng không tồn tại');
  }

  // Cập nhật thông tin hồ sơ hoặc trạng thái của một tài khoản (lọc trường cho phép theo từng vai trò)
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

    // Xác định tài khoản cần sửa thuộc bảng vai trò nào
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

    // Chỉ lấy các trường được phép sửa của vai trò đó và kiểm tra quyền đổi trạng thái
    const roleData = pickAllowedAccountFields(role, sourceWithAddress);
    const nextStatus =
      typeof roleData.status === 'string' ? roleData.status : undefined;
    await assertCanChangeAccountStatus(
      this.directory,
      id,
      role,
      nextStatus,
      currentUser,
    );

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

    // Với khách hàng, đồng bộ trường address vào địa chỉ giao hàng mặc định
    if (role === 'client' && address !== undefined) {
      await syncClientDefaultAddress(
        this.prisma,
        id,
        typeof updated.fullName === 'string' ? updated.fullName : '',
        typeof updated.phone === 'string' ? updated.phone : null,
        typeof address === 'string' ? address : null,
      );
    }

    // Nếu tài khoản bị khóa thì ngắt kết nối socket realtime ngay lập tức
    if (roleData.status === 'inactive') {
      this.realtime?.disconnectUser(id);
    }

    const { password: _, ...rest } = updated;
    // Trả về bản ghi tài khoản sau khi cập nhật (đã loại bỏ trường password)
    return rest;
  }

  // Bật/tắt nhanh trạng thái hoạt động (active/inactive) của một tài khoản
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
    // Chuyển tiếp sang updateUser để áp dụng đầy đủ kiểm tra quyền và ngắt socket nếu khóa
    return this.updateUser(id, { status }, currentUser);
  }

  // Xóa mềm một tài khoản (chuyển sang inactive, ghi deletedAt và ngắt kết nối realtime)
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
    // Không cho phép tự khóa mình hoặc khóa admin hoạt động cuối cùng
    await assertCanChangeAccountStatus(
      this.directory,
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
    // Trả về bản ghi tài khoản vừa bị vô hiệu hóa/xóa mềm (đã bỏ trường password)
    return rest;
  }
}
