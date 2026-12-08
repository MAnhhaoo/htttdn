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
} from './vendors-registration.helper';

// Service xử lý nghiệp vụ quản lý đối tác bán hàng (vendor), gói đăng ký và xét duyệt gian hàng
export class VendorsService extends PrismaBaseService<'vendor'> {
  constructor(
    prismaService: PrismaService,
    private readonly paginationUtilService: PaginationUtilService,
    private readonly queryUtil: QueryUtilService,
    private readonly realtime?: RealtimeService,
  ) {
    super(prismaService, 'vendor');
  }

  // Lấy danh sách vendor có phân trang và lọc theo trạng thái hoạt động
  async getVendors({ status, ...query }: GetVendorsPaginationDto) {
    // Trả về danh sách vendor đã phân trang theo điều kiện lọc
    return this.findVendors(query, {
      ...(status ? { status } : {}),
    });
  }

  // Hàm nội bộ dựng điều kiện tìm kiếm đa trường và truy vấn danh sách vendor phân trang
  private async findVendors(
    { page = 1, itemPerPage = 10, search }: GetVendorsPaginationDto,
    scope: Prisma.VendorWhereInput,
  ) {
    // Tạo điều kiện tìm kiếm theo họ tên, email, số điện thoại, tên cửa hàng và mã số thuế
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

    // Trả về danh sách vendor phân trang (đã ẩn trường mật khẩu)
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

  // Lấy thông tin chi tiết một vendor kèm doanh thu tổng hợp từ các đơn hàng hợp lệ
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

    // Tổng hợp doanh thu các đơn hàng đã xác nhận trở lên của vendor
    const revenueAgg = await this.prismaService.extended.order.aggregate({
      where: {
        vendorId: vendor.id,
        status: { in: ['completed', 'shipping', 'processing', 'confirmed'] },
      },
      _sum: { totalAmount: true },
    });

    // Trả về hồ sơ chi tiết vendor đã chuẩn hóa kèm tổng doanh thu
    return formatVendorDetailPayload(
      vendor,
      Number(revenueAgg._sum.totalAmount) || 0,
      options,
    );
  }

  // Tạo tài khoản đối tác vendor mới sau khi kiểm tra email chưa bị trùng trên toàn hệ thống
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
    // Trả về bản ghi vendor mới tạo (đã bỏ trường password)
    return this.extended.create({
      data: vendorData,
      omit: { password: true },
    });
  }

  // Cập nhật thông tin hồ sơ hoặc trạng thái hoạt động của vendor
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

    // Nếu thay đổi email thì kiểm tra trùng lặp loại trừ chính tài khoản vendor hiện tại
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

    // Nếu tài khoản bị chuyển sang inactive thì ngắt kết nối socket realtime ngay lập tức
    if (rest.status === 'inactive') {
      this.realtime?.disconnectUser(data.id);
    }

    // Trả về bản ghi vendor sau khi đã cập nhật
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

    // Ngắt phiên realtime của vendor vừa bị khóa
    this.realtime?.disconnectUser(vendor.id);
    // Trả về bản ghi vendor đã chuyển sang trạng thái inactive
    return updated;
  }

  // Lấy thông tin gói thuê bao gian hàng hiện tại của vendor kèm số ngày còn lại và phí hoa hồng sàn
  async getSubscriptionMe(vendorId: string) {
    const vendor = await this.extended.findUnique({
      where: { id: vendorId },
      omit: { password: true },
    });
    if (!vendor) {
      throw new NotFoundException('Không tìm thấy thông tin đối tác');
    }

    // Tính toán hạn dùng gói đăng ký (đã hết hạn, sắp hết hạn hay còn bao nhiêu ngày)
    const { isExpired, daysRemaining, isExpiringSoon } =
      computeVendorSubscriptionStatus(vendor.subscriptionExpiresAt);

    // Trả về thông tin vendor kèm tỷ lệ hoa hồng và trạng thái thời hạn gói đăng ký
    return {
      ...vendor,
      commissionRate: getPlatformCommissionRate(),
      isExpired,
      daysRemaining,
      isExpiringSoon,
    };
  }

  // Ghi nhận yêu cầu gia hạn gói đăng ký gian hàng của vendor để chờ duyệt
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

    // Trả về thông tin gói thuê bao mới nhất của vendor sau khi gửi yêu cầu gia hạn
    return this.getSubscriptionMe(vendorId);
  }

  // Lấy danh sách hồ sơ đăng ký mở gian hàng / yêu cầu gia hạn của các vendor
  getRegistrations(
    query: {
      page?: number;
      itemPerPage?: number;
      tab?: string;
      search?: string;
    },
    user?: { role: string; userID: string },
  ) {
    // Trả về danh sách hồ sơ đăng ký vendor có phân trang và số lượng theo từng tab
    return getVendorRegistrations(this.prismaService, query, user);
  }

  // Phê duyệt hồ sơ đăng ký mở gian hàng hoặc duyệt yêu cầu gia hạn gói của vendor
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
    // Trả về thông tin vendor sau khi được phê duyệt và cấp thời hạn gói đăng ký
    return approveVendorRegistration(this.prismaService, id, user, data);
  }

  // Từ chối hồ sơ đăng ký mở gian hàng hoặc yêu cầu gia hạn kèm lý do
  rejectRegistration(
    id: string,
    user: { role: string; userID: string },
    reason: string,
  ) {
    // Trả về thông tin vendor sau khi đã cập nhật trạng thái từ chối
    return rejectVendorRegistration(this.prismaService, id, user, reason);
  }

  // Lấy hồ sơ công khai của một gian hàng để hiển thị trên trang storefront
  getPublicVendorProfile(id: string) {
    // Trả về thông tin công khai của shop (tên shop, điểm đánh giá, sản phẩm, số đơn...)
    return getPublicVendorProfile(this.prismaService, id);
  }
}
