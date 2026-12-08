import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '../../errors/http.error';
import {
  DiscountType,
  Prisma,
  VoucherScope,
  VoucherStatus,
} from '@prisma/client';

import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import type { ActiveCampaignRecord } from '../promotions/promotions-pricing.helper';
import { PromotionsService } from '../promotions/promotions.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { CreateVoucherDto } from '../../validators/voucher.validator';
import { PreviewVoucherDto } from '../../validators/voucher.validator';
import { UpdateVoucherDto } from '../../validators/voucher.validator';
import {
  VOUCHER_DETAILS_INCLUDE,
  type VoucherApplication,
  type VoucherDatabaseClient,
  calculateVoucherDiscounts,
  enrichVoucher,
  syncVoucherProductDetails,
} from './vouchers-calculation.helper';

export type { VoucherApplication };export class VouchersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime?: RealtimeService,
    private readonly promotionsService?: PromotionsService,
  ) {}

  async catalogOffers(productIds: string[]) {
    const now = new Date();
    const offers = await this.prisma.extended.voucher.findMany({
      where: {
        deletedAt: null,
        status: 'active',
        startDate: { lte: now },
        endDate: { gte: now },
        OR: [
          {
            scope: 'platform',
            details: {
              none: {
                productId: { not: null },
                orderId: null,
                reversedAt: null,
              },
            },
          },
          {
            details: {
              some: {
                productId: { in: productIds },
                orderId: null,
                reversedAt: null,
              },
            },
          },
        ],
      },
      select: {
        id: true,
        code: true,
        name: true,
        scope: true,
        vendorId: true,
        discountType: true,
        discountValue: true,
        minOrderAmount: true,
        maxDiscountAmount: true,
        startDate: true,
        endDate: true,
        perUserLimit: true,
        quantity: true,
        usedQuantity: true,
        details: {
          where: {
            productId: { in: productIds },
            orderId: null,
            reversedAt: null,
          },
          select: { productId: true },
        },
      },
    });
    return offers
      .filter((offer) => offer.usedQuantity < offer.quantity)
      .map(({ quantity: _q, usedQuantity: _u, details, ...offer }) => ({
        ...offer,
        productIds: details.map((detail) => detail.productId),
      }));
  }

  private emitUpdated(voucher: { id: string; vendorId: string | null }) {
    const payload = { voucherId: voucher.id };
    this.realtime?.emitToCatalog('voucher:updated', payload);
    this.realtime?.emitToAdmins('voucher:updated', payload);
    if (voucher.vendorId) {
      this.realtime?.emitToVendor(voucher.vendorId, 'voucher:updated', payload);
    }
  }

  async create(dto: CreateVoucherDto, user: UserInfo) {
    if (user.role !== 'admin' && user.role !== 'vendor') {
      throw new ForbiddenException('Chỉ admin hoặc vendor được tạo voucher');
    }

    const scope =
      user.role === 'admin' ? VoucherScope.platform : VoucherScope.vendor;
    let productIds = [...new Set(dto.productIds ?? [])];
    const categoryIds = [...new Set(dto.categoryIds ?? [])];

    if (scope === VoucherScope.vendor) {
      if (!productIds.length) {
        throw new BadRequestException('Vendor phải chọn ít nhất một sản phẩm');
      }
      await this.assertOwnedProducts(productIds, user.userID);
    } else {
      if (productIds.length) {
        await this.assertProductsExist(productIds);
      } else if (categoryIds.length) {
        productIds = await this.resolveCategoryProductIds(categoryIds);
      }
    }

    if (dto.campaignId) {
      await this.assertCampaignExists(dto.campaignId);
    }

    const duplicate = await this.prisma.extended.voucher.findUnique({
      where: { code: dto.code },
    });
    if (duplicate) throw new ConflictException('Mã voucher đã tồn tại');

    const { productIds: _productIds, categoryIds: _categoryIds, ...data } = dto;
    const created = await this.prisma.extended.voucher.create({
      data: {
        ...data,
        scope,
        adminId: user.role === 'admin' ? user.userID : undefined,
        vendorId: user.role === 'vendor' ? user.userID : undefined,
        details: productIds.length
          ? { create: productIds.map((productId) => ({ productId })) }
          : undefined,
      },
      include: VOUCHER_DETAILS_INCLUDE,
    });
    this.emitUpdated(created);
    return enrichVoucher(created);
  }

  async getMine(userId: string) {
    const list = await this.prisma.extended.voucher.findMany({
      where: {
        OR: [{ adminId: userId }, { vendorId: userId }],
        deletedAt: null,
      },
      include: VOUCHER_DETAILS_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return list.map((v) => enrichVoucher(v));
  }

  async getAll() {
    const list = await this.prisma.extended.voucher.findMany({
      where: { deletedAt: null },
      include: {
        ...VOUCHER_DETAILS_INCLUDE,
        admin: { select: { id: true, fullName: true } },
        vendor: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return list.map((v) => enrichVoucher(v));
  }

  async getAvailable() {
    const now = new Date();
    const vouchers = await this.prisma.extended.voucher.findMany({
      where: {
        deletedAt: null,
        status: VoucherStatus.active,
        startDate: { lte: now },
        endDate: { gte: now },
      },
      include: {
        ...VOUCHER_DETAILS_INCLUDE,
        admin: { select: { id: true, fullName: true } },
        vendor: { select: { id: true, fullName: true } },
      },
      orderBy: { endDate: 'asc' },
    });
    return vouchers
      .filter((voucher) => voucher.usedQuantity < voucher.quantity)
      .map((v) => enrichVoucher(v));
  }

  async getById(id: string, user: UserInfo) {
    const voucher = await this.prisma.extended.voucher.findFirst({
      where: { id, deletedAt: null },
      include: VOUCHER_DETAILS_INCLUDE,
    });
    if (!voucher) throw new NotFoundException('Voucher không tồn tại');
    if (
      user.role !== 'admin' &&
      voucher.vendorId !== user.userID &&
      voucher.adminId !== user.userID
    ) {
      throw new ForbiddenException('Bạn không có quyền xem voucher này');
    }
    return enrichVoucher(voucher);
  }

  async getUsageDetail(id: string, user: UserInfo) {
    const voucher = await this.getById(id, user);
    const usages = await this.prisma.extended.voucherDetail.findMany({
      where: { voucherId: id, orderId: { not: null } },
      include: {
        order: {
          select: {
            id: true,
            orderCode: true,
            status: true,
            subtotalAmount: true,
            discountAmount: true,
            totalAmount: true,
            createdAt: true,
            client: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const activeUsages = usages.filter((u) => !u.reversedAt);
    const totalDiscountGiven = activeUsages.reduce(
      (sum, u) => sum + Number(u.discountAmount ?? 0),
      0,
    );
    return {
      voucher,
      usages: usages.map((u) => ({
        id: u.id,
        orderId: u.orderId,
        orderCode: u.order?.orderCode ?? null,
        orderStatus: u.order?.status ?? null,
        orderTotal: Number(u.order?.totalAmount ?? 0),
        customerName:
          user.role === 'vendor'
            ? 'Khách hàng MIVA'
            : (u.order?.client?.fullName ?? 'Khách hàng'),
        customerEmail:
          user.role === 'vendor' ? '' : (u.order?.client?.email ?? ''),
        eligibleAmount: Number(u.eligibleAmount ?? 0),
        discountAmount: Number(u.discountAmount ?? 0),
        reversedAt: u.reversedAt,
        createdAt: u.createdAt,
      })),
      summary: {
        totalUsed: activeUsages.length,
        totalReversed: usages.length - activeUsages.length,
        totalDiscountGiven,
      },
    };
  }

  async update(id: string, dto: UpdateVoucherDto, user: UserInfo) {
    const current = await this.getById(id, user);
    if (
      user.role !== 'admin' &&
      current.vendorId !== user.userID &&
      current.adminId !== user.userID
    ) {
      throw new ForbiddenException(
        'Admin chỉ được vô hiệu hóa voucher của vendor',
      );
    }

    let productIds = dto.productIds ? [...new Set(dto.productIds)] : undefined;
    if (current.scope === VoucherScope.vendor && productIds) {
      await this.assertOwnedProducts(productIds, current.vendorId!);
    }
    if (current.scope === VoucherScope.platform) {
      if (productIds !== undefined) {
        if (productIds.length) {
          await this.assertProductsExist(productIds);
        }
      } else if (dto.categoryIds !== undefined) {
        const categoryIds = [...new Set(dto.categoryIds)];
        productIds = categoryIds.length
          ? await this.resolveCategoryProductIds(categoryIds)
          : [];
      }
    }
    if (dto.campaignId) {
      await this.assertCampaignExists(dto.campaignId);
    }
    const quantity = dto.quantity ?? current.quantity;
    const perUserLimit = dto.perUserLimit ?? current.perUserLimit;
    if (quantity < current.usedQuantity) {
      throw new BadRequestException(
        'Số lượng voucher không được nhỏ hơn số lượt đã dùng',
      );
    }
    if (perUserLimit > quantity) {
      throw new BadRequestException(
        'Giới hạn mỗi người không được vượt quá số lượng voucher',
      );
    }
    const startDate = new Date(dto.startDate ?? current.startDate);
    const endDate = new Date(dto.endDate ?? current.endDate);
    if (endDate <= startDate) {
      throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    }
    const discountType = dto.discountType ?? current.discountType;
    const discountValue = Number(dto.discountValue ?? current.discountValue);
    if (discountType === DiscountType.percentage && discountValue > 100) {
      throw new BadRequestException('Phần trăm giảm không được vượt quá 100');
    }
    if (dto.code && dto.code !== current.code) {
      const duplicate = await this.prisma.extended.voucher.findUnique({
        where: { code: dto.code },
      });
      if (duplicate) throw new ConflictException('Mã voucher đã tồn tại');
    }

    const { productIds: _productIds, categoryIds: _categoryIds, ...data } = dto;
    const updated = await this.prisma.extendedTransaction(async (tx) => {
      if (productIds !== undefined) {
        await syncVoucherProductDetails(tx, id, productIds);
      }

      return tx.voucher.update({
        where: { id },
        data,
        include: VOUCHER_DETAILS_INCLUDE,
      });
    });
    this.emitUpdated(updated);
    return enrichVoucher(updated);
  }

  async setStatus(
    id: string,
    status: VoucherStatus,
    user: UserInfo,
    moderation = false,
  ) {
    const voucher = await this.getById(id, user);
    if (
      !moderation &&
      voucher.vendorId !== user.userID &&
      voucher.adminId !== user.userID
    ) {
      throw new ForbiddenException('Bạn không có quyền cập nhật voucher này');
    }
    const updated = await this.prisma.extended.voucher.update({
      where: { id },
      data: { status },
    });
    this.emitUpdated(updated);
    return updated;
  }

  async extend(id: string, newEndDateStr: string, user: UserInfo) {
    const voucher = await this.getById(id, user);
    if (
      user.role !== 'admin' &&
      voucher.vendorId !== user.userID &&
      voucher.adminId !== user.userID
    ) {
      throw new ForbiddenException('Bạn không có quyền gia hạn voucher này');
    }

    const newEndDate = new Date(newEndDateStr);
    if (isNaN(newEndDate.getTime()) || newEndDate <= new Date()) {
      throw new BadRequestException('Hạn kết thúc mới phải ở tương lai');
    }
    if (new Date(voucher.startDate) >= newEndDate) {
      throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    }

    if (user.role === 'vendor' && voucher.status === VoucherStatus.inactive) {
      throw new ForbiddenException(
        'Voucher đang tạm ngưng hoặc bị khóa, không thể tự động kích hoạt khi gia hạn',
      );
    }

    const nextStatus =
      voucher.status === VoucherStatus.expired
        ? VoucherStatus.active
        : voucher.status;

    const updated = await this.prisma.extended.voucher.update({
      where: { id },
      data: { endDate: newEndDate, status: nextStatus },
      include: VOUCHER_DETAILS_INCLUDE,
    });

    this.emitUpdated(updated);
    return enrichVoucher(updated);
  }

  async remove(id: string, user: UserInfo) {
    const voucher = await this.getById(id, user);
    if (
      user.role !== 'admin' &&
      voucher.vendorId !== user.userID &&
      voucher.adminId !== user.userID
    ) {
      throw new ForbiddenException('Bạn không có quyền xóa voucher này');
    }
    const now = new Date();
    const updated = await this.prisma.extendedTransaction(async (tx) => {
      await tx.voucherDetail.updateMany({
        where: { voucherId: id, orderId: null, reversedAt: null },
        data: { reversedAt: now },
      });
      return tx.voucher.update({
        where: { id },
        data: {
          code: `${voucher.code.slice(0, 32)}-DEL-${Date.now()}`,
          status: VoucherStatus.inactive,
          deletedAt: now,
        },
      });
    });
    this.emitUpdated(updated);
    return updated;
  }

  async preview(dto: PreviewVoucherDto, userId: string) {
    const activeCampaigns = this.promotionsService
      ? await this.promotionsService.loadActiveCampaigns()
      : [];
    return this.calculate(
      dto.codes,
      userId,
      dto.items,
      this.prisma.extended as unknown as Prisma.TransactionClient,
      new Map<string, number>(),
      activeCampaigns,
    );
  }

  calculate(
    codes: string[],
    userId: string,
    requestedItems: Array<{ productVariantId: string; quantity: number }>,
    db: VoucherDatabaseClient,
    plannedUses = new Map<string, number>(),
    activeCampaigns: ActiveCampaignRecord[] = [],
  ) {
    return calculateVoucherDiscounts(
      codes,
      userId,
      requestedItems,
      db,
      plannedUses,
      activeCampaigns,
    );
  }

  private async assertProductsExist(productIds: string[]) {
    const count = await this.prisma.extended.product.count({
      where: { id: { in: productIds }, deletedAt: null },
    });
    if (count !== productIds.length) {
      throw new BadRequestException('Có sản phẩm áp dụng không tồn tại');
    }
  }

  private async assertCampaignExists(campaignId: string) {
    const found = await this.prisma.extended.promotionCampaign.findFirst({
      where: { id: campaignId, deletedAt: null },
      select: { id: true },
    });
    if (!found) {
      throw new BadRequestException('Chương trình khuyến mãi không tồn tại');
    }
  }

  private async assertOwnedProducts(productIds: string[], vendorId: string) {
    const count = await this.prisma.extended.product.count({
      where: { id: { in: productIds }, vendorId, deletedAt: null },
    });
    if (count !== productIds.length) {
      throw new ForbiddenException('Có sản phẩm không thuộc cửa hàng của bạn');
    }
  }

  private async resolveCategoryProductIds(
    categoryIds: string[],
  ): Promise<string[]> {
    const [validCategories, products] = await Promise.all([
      this.prisma.extended.category.count({
        where: { id: { in: categoryIds }, deletedAt: null },
      }),
      this.prisma.extended.product.findMany({
        where: { categoryId: { in: categoryIds }, deletedAt: null },
        select: { id: true },
      }),
    ]);
    if (validCategories !== categoryIds.length) {
      throw new BadRequestException('Có danh mục áp dụng không tồn tại');
    }
    if (products.length === 0) {
      throw new BadRequestException(
        'Các danh mục đã chọn hiện chưa có sản phẩm nào',
      );
    }
    return products.map((p) => p.id);
  }
}
