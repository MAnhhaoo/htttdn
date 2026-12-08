import { NotFoundException } from '../../errors/http.error';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../config/database.config';
import { PrismaBaseService } from '../../models/base.model';
import { assertEmailAvailable } from '../../utils/account-email.util';
import {
  PaginationUtilService,
  paginatePrismaQuery,
} from '../../utils/pagination.util';
import { QueryUtilService } from '../../utils/query.util';
import {
  SUBSCRIPTION_PLAN_FEES,
  computeVendorSubscriptionStatus,
  normalizeSubscriptionPlan,
} from '../../utils/vendor-approval.util';
import { RealtimeService } from '../../realtime/realtime.service';
import { CreateVendorDto } from '../../validators/vendor.validator';
import { GetVendorsPaginationDto } from '../../validators/vendor.validator';
import { UpdateVendorDto } from '../../validators/vendor.validator';
import {
  VENDOR_DETAIL_INCLUDE,
  formatVendorDetailPayload,
  getPlatformCommissionRate,
  getPublicVendorProfile,
} from './vendors-profile.helper';
import {
  approveVendorRegistration,
  getVendorRegistrations,
  rejectVendorRegistration,
} from './vendors-registration.helper';export class VendorsService extends PrismaBaseService<'vendor'> {
  constructor(
    prismaService: PrismaService,
    private readonly paginationUtilService: PaginationUtilService,
    private readonly queryUtil: QueryUtilService,
    private readonly realtime?: RealtimeService,
  ) {
    super(prismaService, 'vendor');
  }

  async getVendors({ status, ...query }: GetVendorsPaginationDto) {
    return this.findVendors(query, {
      ...(status ? { status } : {}),
    });
  }

  private async findVendors(
    { page = 1, itemPerPage = 10, search }: GetVendorsPaginationDto,
    scope: Prisma.VendorWhereInput,
  ) {
    const searchCondition = this.queryUtil.createStringSearchCondition(search, [
      'fullName',
      'email',
      'phone',
      'storeName',
      'taxId',
    ]) as Prisma.VendorWhereInput;

    const where: Prisma.VendorWhereInput = {
      ...scope,
      ...searchCondition,
    };

    return paginatePrismaQuery(
      this.extended,
      { page, itemPerPage },
      {
        omit: { password: true },
        where,
        orderBy: { createdAt: 'desc' },
      },
    );
  }

  async getVendor(
    where: Prisma.VendorWhereUniqueInput,
    options?: { maskCustomerPii?: boolean },
  ) {
    const vendor = await this.extended.findUnique({
      where,
      omit: { password: true },
      include: VENDOR_DETAIL_INCLUDE,
    });

    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    const revenueAgg = await this.prismaService.extended.order.aggregate({
      where: {
        vendorId: vendor.id,
        status: { in: ['completed', 'shipping', 'processing', 'confirmed'] },
      },
      _sum: { totalAmount: true },
    });

    return formatVendorDetailPayload(
      vendor,
      Number(revenueAgg._sum.totalAmount) || 0,
      options,
    );
  }

  async createVendor(createVendorDto: CreateVendorDto) {
    const {
      address,
      id: _id,
      createdBy: _createdBy,
      ...rest
    } = createVendorDto;
    const vendorData: Prisma.VendorCreateInput = {
      ...rest,
      ...(typeof address === 'string'
        ? { address: address.trim() || null }
        : {}),
      email: rest.email.trim().toLowerCase(),
    };
    await assertEmailAvailable(this.prismaService.extended, vendorData.email);
    return this.extended.create({
      data: vendorData,
      omit: { password: true },
    });
  }

  async updateVendor(params: {
    where: Prisma.VendorWhereUniqueInput;
    data: UpdateVendorDto;
  }) {
    const { where, data: dataUpdate } = params;
    const { address, ...rest } = dataUpdate;
    const vendorData: Prisma.VendorUpdateInput = {
      ...rest,
      ...(address !== undefined
        ? {
            address:
              typeof address === 'string' ? address.trim() || null : null,
          }
        : {}),
      ...(rest.status ? { deletedAt: null } : {}),
    };

    if (typeof rest.email === 'string') {
      const normalizedEmail = rest.email.trim().toLowerCase();
      vendorData.email = normalizedEmail;
      const current = where.id
        ? { id: where.id }
        : await this.prismaService.extended.vendor.findUnique({
            where,
            select: { id: true },
          });
      await assertEmailAvailable(
        this.prismaService.extended,
        normalizedEmail,
        current ? { role: 'vendor', id: current.id } : undefined,
      );
    }

    const data = await this.extended.update({
      data: vendorData,
      where,
      omit: { password: true },
    });

    if (rest.status === 'inactive') {
      this.realtime?.disconnectUser(data.id);
    }

    return data;
  }

  /**
   * Tài khoản vendor chỉ khóa (status = inactive), không xóa.
   */
  async deleteVendor(where: Prisma.VendorWhereUniqueInput) {
    const vendor = await this.extended.findUnique({ where });

    if (!vendor) {
      throw new NotFoundException('Vendor không tồn tại');
    }

    const updated = await this.extended.update({
      where,
      omit: { password: true },
      data: { status: 'inactive', deletedAt: null },
    });

    this.realtime?.disconnectUser(vendor.id);
    return updated;
  }

  async getSubscriptionMe(vendorId: string) {
    const vendor = await this.extended.findUnique({
      where: { id: vendorId },
      omit: { password: true },
    });
    if (!vendor) {
      throw new NotFoundException('Không tìm thấy thông tin đối tác');
    }

    const { isExpired, daysRemaining, isExpiringSoon } =
      computeVendorSubscriptionStatus(vendor.subscriptionExpiresAt);

    return {
      ...vendor,
      commissionRate: getPlatformCommissionRate(),
      isExpired,
      daysRemaining,
      isExpiringSoon,
    };
  }

  async renewSubscription(vendorId: string, plan: string) {
    const validPlan = normalizeSubscriptionPlan(plan);
    const fee = SUBSCRIPTION_PLAN_FEES[validPlan];

    await this.extended.update({
      where: { id: vendorId },
      data: {
        renewalRequested: true,
        renewalPlan: validPlan,
        renewalRequestedAt: new Date(),
        subscriptionFee: fee,
      },
      omit: { password: true },
    });

    return this.getSubscriptionMe(vendorId);
  }

  getRegistrations(
    query: {
      page?: number;
      itemPerPage?: number;
      tab?: string;
      search?: string;
    },
    user?: { role: string; userID: string },
  ) {
    return getVendorRegistrations(this.prismaService, query, user);
  }

  approveRegistration(
    id: string,
    user: {
      role: string;
      userID: string;
      fullName?: string;
      userEmail?: string;
    },
    data?: { plan?: string; note?: string },
  ) {
    return approveVendorRegistration(this.prismaService, id, user, data);
  }

  rejectRegistration(
    id: string,
    user: { role: string; userID: string },
    reason: string,
  ) {
    return rejectVendorRegistration(this.prismaService, id, user, reason);
  }

  getPublicVendorProfile(id: string) {
    return getPublicVendorProfile(this.prismaService, id);
  }
}
