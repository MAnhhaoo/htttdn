import { NotFoundException } from '../../errors/http.error';
import { Prisma } from '@prisma/client';
import { PrismaBaseService } from '../../models/base.model';
import { PrismaService } from '../../config/database.config';
import { AccountDirectoryService } from '../../models/account-directory.model';
import {
  PaginationUtilService,
  paginatePrismaQuery,
} from '../../utils/pagination.util';
import { QueryUtilService } from '../../utils/query.util';
import { assertEmailAvailable } from '../../utils/account-email.util';
import { RealtimeService } from '../../realtime/realtime.service';
import type { UserInfo } from '../../types/auth.types';
import { UpdateAdminDto } from '../../validators/admin.validator';
import { GetAdminsPaginationDto } from '../../validators/admin.validator';

// Service quản lý tài khoản quản trị viên (danh sách, chi tiết, cập nhật và khóa tài khoản an toàn)
export class AdminsService extends PrismaBaseService<'admin'> {
  private readonly fallbackDirectory: AccountDirectoryService;

  constructor(
    prismaService: PrismaService,
    private readonly paginationUtilService: PaginationUtilService,
    private readonly queryUtil: QueryUtilService,
    private readonly realtime?: RealtimeService,
    private readonly accountDirectory?: AccountDirectoryService,
  ) {
    super(prismaService, 'admin');
    this.fallbackDirectory = new AccountDirectoryService(prismaService);
  }

  // Lấy instance AccountDirectoryService dùng để kiểm tra ràng buộc khóa admin
  private get directory(): AccountDirectoryService {
    // Trả về directory được inject hoặc instance dự phòng nội bộ
    return this.accountDirectory ?? this.fallbackDirectory;
  }

  // Lấy danh sách quản trị viên có phân trang và lọc theo trạng thái hoạt động
  async getAdmins({ status, ...query }: GetAdminsPaginationDto) {
    // Trả về danh sách quản trị viên đã phân trang
    return this.findAdmins(query, {
      ...(status ? { status } : {}),
    });
  }

  // Hàm nội bộ dựng điều kiện tìm kiếm đa trường và truy vấn danh sách admin phân trang
  private async findAdmins(
    { page = 1, itemPerPage = 10, search }: GetAdminsPaginationDto,
    scope: Prisma.AdminWhereInput,
  ) {
    // Tạo điều kiện tìm kiếm theo tên, email, số điện thoại và phòng ban
    const searchCondition = this.queryUtil.createStringSearchCondition(search, [
      'fullName',
      'email',
      'phone',
      'department',
    ]) as Prisma.AdminWhereInput;

    const where: Prisma.AdminWhereInput = {
      ...scope,
      ...searchCondition,
    };

    // Trả về danh sách admin phân trang (đã ẩn trường mật khẩu)
    return paginatePrismaQuery(
      this.extended,
      { page, itemPerPage },
      {
        omit: { password: true },
        where,
        orderBy: {
          createdAt: 'desc',
        },
      },
    );
  }

  // Lấy thông tin chi tiết của một quản trị viên theo điều kiện duy nhất
  async getAdmin(where: Prisma.AdminWhereUniqueInput) {
    const admin = await this.extended.findUnique({
      where,
      omit: { password: true },
    });

    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    // Trả về thông tin chi tiết admin kèm trường role = 'admin'
    return {
      ...admin,
      role: 'admin' as const,
    };
  }

  // Kiểm tra điều kiện an toàn trước khi khóa admin (không tự khóa mình và không khóa admin cuối cùng)
  private async assertCanLockAdmin(
    targetId: string | undefined,
    currentUser?: UserInfo,
  ) {
    // Trả về kết quả kiểm tra từ AccountDirectoryService (ném lỗi nếu vi phạm)
    return this.directory.assertCanLockAdmin(targetId, currentUser?.userID);
  }

  // Cập nhật thông tin hoặc trạng thái hoạt động của một quản trị viên
  async updateAdmin(params: {
    where: Prisma.AdminWhereUniqueInput;
    data: UpdateAdminDto;
    currentUser?: UserInfo;
  }) {
    const { where, currentUser } = params;
    const dataUpdate: Prisma.AdminUpdateInput = { ...params.data };

    if (params.data.status) {
      dataUpdate.deletedAt = null;
    }

    // Nếu chuyển trạng thái sang inactive thì kiểm tra quy tắc bảo vệ tài khoản admin
    if (params.data.status === 'inactive') {
      await this.assertCanLockAdmin(where.id, currentUser);
    }

    // Nếu thay đổi email thì kiểm tra trùng lặp loại trừ chính tài khoản admin hiện tại
    if (typeof params.data.email === 'string') {
      const normalizedEmail = params.data.email.trim().toLowerCase();
      dataUpdate.email = normalizedEmail;
      const current = where.id
        ? { id: where.id }
        : await this.prismaService.extended.admin.findUnique({
            where,
            select: { id: true },
          });
      await assertEmailAvailable(
        this.prismaService.extended,
        normalizedEmail,
        current ? { role: 'admin', id: current.id } : undefined,
      );
    }

    const data = await this.extended.update({
      data: dataUpdate,
      where,
      omit: { password: true },
    });

    // Ngắt kết nối realtime nếu admin vừa bị khóa tài khoản
    if (params.data.status === 'inactive') {
      this.realtime?.disconnectUser(data.id);
    }

    // Trả về bản ghi quản trị viên sau khi cập nhật (đã ẩn password)
    return data;
  }

  /**
   * Tài khoản admin chỉ khóa (status = inactive), không xóa.
   */
  async deleteAdmin(
    where: Prisma.AdminWhereUniqueInput,
    currentUser?: UserInfo,
  ) {
    const admin = await this.extended.findUnique({
      where,
    });

    if (!admin) {
      throw new NotFoundException('Admin không tồn tại');
    }

    await this.assertCanLockAdmin(admin.id, currentUser);

    const updated = await this.extended.update({
      where,
      omit: { password: true },
      data: {
        status: 'inactive',
        deletedAt: null,
      },
    });

    // Ngắt socket realtime của admin vừa bị khóa
    this.realtime?.disconnectUser(admin.id);
    // Trả về bản ghi admin đã được chuyển sang trạng thái inactive
    return updated;
  }
}
