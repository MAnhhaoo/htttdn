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

import { GetAdminsPaginationDto } from '../../validators/admin.validator';export class AdminsService extends PrismaBaseService<'admin'> {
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

  private get directory(): AccountDirectoryService {
    return this.accountDirectory ?? this.fallbackDirectory;
  }

  async getAdmins({ status, ...query }: GetAdminsPaginationDto) {
    return this.findAdmins(query, {
      ...(status ? { status } : {}),
    });
  }

  private async findAdmins(
    { page = 1, itemPerPage = 10, search }: GetAdminsPaginationDto,
    scope: Prisma.AdminWhereInput,
  ) {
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

  async getAdmin(where: Prisma.AdminWhereUniqueInput) {
    const admin = await this.extended.findUnique({
      where,
      omit: { password: true },
    });

    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    return {
      ...admin,
      role: 'admin' as const,
    };
  }

  private async assertCanLockAdmin(
    targetId: string | undefined,
    currentUser?: UserInfo,
  ) {
    return this.directory.assertCanLockAdmin(targetId, currentUser?.userID);
  }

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

    if (params.data.status === 'inactive') {
      await this.assertCanLockAdmin(where.id, currentUser);
    }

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

    if (params.data.status === 'inactive') {
      this.realtime?.disconnectUser(data.id);
    }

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

    this.realtime?.disconnectUser(admin.id);
    return updated;
  }
}
