import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '../../errors/http.error';
import { Prisma, PromotionStatus } from '@prisma/client';
import { PrismaService } from '../../config/database.config';
import { RealtimeService } from '../../realtime/realtime.service';
import {
  CreatePromotionCampaignDto,
  GetPromotionsQueryDto,
  UpdatePromotionCampaignDto,
} from '../../validators/promotion.validator';
import {
  CAMPAIGN_DETAIL_INCLUDE,
  formatCampaignDetail,
} from './promotions-format.helper';
import { type ActiveCampaignRecord } from './promotions-pricing.helper';

export type PromotionDbClient = Pick<
  Prisma.TransactionClient,
  'promotionCampaign'
>;

// Service quản lý các chương trình khuyến mãi (giảm giá trực tiếp sản phẩm và bậc giảm theo giá trị hóa đơn)
export class PromotionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime?: RealtimeService,
  ) {}

  // Phát sự kiện realtime khi chiến dịch khuyến mãi thay đổi tới storefront và admin
  private emitUpdated(campaignId: string) {
    const payload = { campaignId };
    this.realtime?.emitToCatalog('promotion:updated', payload);
    this.realtime?.emitToAdmins('promotion:updated', payload);
  }

  // Nạp tất cả chiến dịch khuyến mãi đang chạy tại thời điểm hiện tại kèm sản phẩm giảm giá và bậc hóa đơn
  async loadActiveCampaigns(
    db: PromotionDbClient = this.prisma
      .extended as unknown as PromotionDbClient,
    now = new Date(),
  ): Promise<ActiveCampaignRecord[]> {
    // Trả về mảng các chiến dịch đang hoạt động dùng cho hiển thị catalog và tính giá checkout
    return db.promotionCampaign.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        status: PromotionStatus.active,
        startDate: { lte: now },
        endDate: { gte: now },
      },
      select: {
        id: true,
        code: true,
        name: true,
        year: true,
        season: true,
        startDate: true,
        endDate: true,
        productDiscounts: {
          where: { deletedAt: null },
          select: {
            id: true,
            campaignId: true,
            productId: true,
            discountType: true,
            discountValue: true,
            maxDiscountAmount: true,
          },
        },
        invoiceTiers: {
          where: { deletedAt: null },
          orderBy: { minOrderAmount: 'asc' },
          select: {
            id: true,
            campaignId: true,
            tierName: true,
            invoiceType: true,
            minOrderAmount: true,
            maxOrderAmount: true,
            discountType: true,
            discountValue: true,
            maxDiscountAmount: true,
          },
        },
      },
    });
  }

  // Tổng hợp khuyến mãi công khai cho storefront (ưu tiên mức giảm tốt nhất cho mỗi sản phẩm)
  async getActiveCatalogPromotions(productIds?: string[]) {
    const campaigns = await this.loadActiveCampaigns();
    const productFilter = productIds?.length ? new Set(productIds) : null;

    const productPromos: Record<
      string,
      {
        productId: string;
        campaignId: string;
        campaignCode: string;
        campaignName: string;
        year: number;
        season: string | null;
        discountType: string;
        discountValue: number;
        maxDiscountAmount: number | null;
        endDate: Date;
      }
    > = {};

    const invoiceTiers: Array<{
      id: string;
      campaignId: string;
      campaignCode: string;
      campaignName: string;
      year: number;
      tierName: string;
      invoiceType: string;
      minOrderAmount: number;
      maxOrderAmount: number | null;
      discountType: string;
      discountValue: number;
      maxDiscountAmount: number | null;
    }> = [];

    // Duyệt qua từng chiến dịch để gom khuyến mãi cao nhất cho từng sản phẩm và các bậc giảm hóa đơn
    for (const c of campaigns) {
      for (const pd of c.productDiscounts) {
        if (productFilter && !productFilter.has(pd.productId)) continue;
        const current = productPromos[pd.productId];
        const nextVal = Number(pd.discountValue);
        if (!current || nextVal > current.discountValue) {
          productPromos[pd.productId] = {
            productId: pd.productId,
            campaignId: c.id,
            campaignCode: c.code,
            campaignName: c.name,
            year: c.year,
            season: c.season,
            discountType: pd.discountType,
            discountValue: nextVal,
            maxDiscountAmount: pd.maxDiscountAmount
              ? Number(pd.maxDiscountAmount)
              : null,
            endDate: c.endDate,
          };
        }
      }
      for (const tier of c.invoiceTiers) {
        invoiceTiers.push({
          id: tier.id,
          campaignId: c.id,
          campaignCode: c.code,
          campaignName: c.name,
          year: c.year,
          tierName: tier.tierName,
          invoiceType: tier.invoiceType,
          minOrderAmount: Number(tier.minOrderAmount),
          maxOrderAmount: tier.maxOrderAmount
            ? Number(tier.maxOrderAmount)
            : null,
          discountType: tier.discountType,
          discountValue: Number(tier.discountValue),
          maxDiscountAmount: tier.maxDiscountAmount
            ? Number(tier.maxDiscountAmount)
            : null,
        });
      }
    }

    // Sắp xếp các bậc giảm hóa đơn theo ngưỡng đơn tối thiểu tăng dần
    invoiceTiers.sort((a, b) => a.minOrderAmount - b.minOrderAmount);

    // Trả về danh sách chiến dịch tóm tắt, map khuyến mãi theo productId và mảng bậc giảm hóa đơn
    return {
      campaigns: campaigns.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        year: c.year,
        season: c.season,
        startDate: c.startDate,
        endDate: c.endDate,
        productCount: c.productDiscounts.length,
        tierCount: c.invoiceTiers.length,
      })),
      productPromos,
      invoiceTiers,
    };
  }

  // Liệt kê danh sách chương trình khuyến mãi cho trang quản trị kèm bộ lọc năm, trạng thái, loại ưu đãi và từ khóa
  async listCampaigns(query: GetPromotionsQueryDto) {
    const where: Prisma.PromotionCampaignWhereInput = {
      deletedAt: null,
      ...(query.year ? { year: query.year } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { name: { contains: query.search, mode: 'insensitive' } },
              { season: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.fromDate
        ? { startDate: { gte: new Date(query.fromDate) } }
        : {}),
      ...(query.toDate ? { endDate: { lte: new Date(query.toDate) } } : {}),
      ...(query.promotionKind === 'product_discount'
        ? { productDiscounts: { some: { deletedAt: null } } }
        : query.promotionKind === 'invoice_tier'
          ? { invoiceTiers: { some: { deletedAt: null } } }
          : query.promotionKind === 'voucher'
            ? { vouchers: { some: { deletedAt: null } } }
            : {}),
    };

    const [campaigns, yearGroups] = await Promise.all([
      this.prisma.extended.promotionCampaign.findMany({
        where,
        include: CAMPAIGN_DETAIL_INCLUDE,
        orderBy: [
          { year: 'desc' },
          { isActive: 'desc' },
          { startDate: 'desc' },
        ],
      }),
      this.prisma.extended.promotionCampaign.findMany({
        where: { deletedAt: null },
        select: { year: true },
        distinct: ['year'],
        orderBy: { year: 'desc' },
      }),
    ]);

    // Trả về danh sách chiến dịch đã định dạng và danh sách các năm có chiến dịch để render bộ lọc
    return {
      list: campaigns.map((c) => formatCampaignDetail(c)),
      availableYears: yearGroups.map((y) => y.year),
    };
  }

  // Lấy chi tiết một chiến dịch khuyến mãi theo id
  async getCampaignById(id: string) {
    const campaign = await this.prisma.extended.promotionCampaign.findFirst({
      where: { id, deletedAt: null },
      include: CAMPAIGN_DETAIL_INCLUDE,
    });
    if (!campaign) {
      throw new NotFoundException('Chương trình khuyến mãi không tồn tại');
    }
    // Trả về dữ liệu chi tiết chiến dịch khuyến mãi đã chuẩn hóa
    return formatCampaignDetail(campaign);
  }

  // Tạo mới một chiến dịch khuyến mãi kèm danh sách sản phẩm giảm giá và các bậc giảm hóa đơn
  async createCampaign(dto: CreatePromotionCampaignDto, adminId: string) {
    // Kiểm tra mã chương trình không bị trùng lặp
    const duplicate = await this.prisma.extended.promotionCampaign.findUnique({
      where: { code: dto.code },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException(`Mã chương trình "${dto.code}" đã tồn tại`);
    }

    await this.assertProductsExist(
      dto.productDiscounts.map((item) => item.productId),
    );

    const created = await this.prisma.extended.promotionCampaign.create({
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description ?? null,
        year: dto.year,
        season: dto.season ?? null,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        status: dto.isActive ? PromotionStatus.active : dto.status,
        isActive: dto.isActive,
        adminId,
        productDiscounts: dto.productDiscounts.length
          ? {
              create: dto.productDiscounts.map((pd) => ({
                productId: pd.productId,
                discountType: pd.discountType,
                discountValue: pd.discountValue,
                maxDiscountAmount: pd.maxDiscountAmount ?? null,
              })),
            }
          : undefined,
        invoiceTiers: dto.invoiceTiers.length
          ? {
              create: dto.invoiceTiers.map((tier) => ({
                tierName: tier.tierName,
                invoiceType: tier.invoiceType,
                minOrderAmount: tier.minOrderAmount,
                maxOrderAmount: tier.maxOrderAmount ?? null,
                discountType: tier.discountType,
                discountValue: tier.discountValue,
                maxDiscountAmount: tier.maxDiscountAmount ?? null,
              })),
            }
          : undefined,
      },
      include: CAMPAIGN_DETAIL_INCLUDE,
    });

    this.emitUpdated(created.id);
    // Trả về chiến dịch khuyến mãi vừa tạo đã chuẩn hóa
    return formatCampaignDetail(created);
  }

  // Cập nhật thông tin chiến dịch và đồng bộ lại sản phẩm giảm giá + bậc hóa đơn trong transaction
  async updateCampaign(id: string, dto: UpdatePromotionCampaignDto) {
    const existing = await this.prisma.extended.promotionCampaign.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, code: true, startDate: true, endDate: true },
    });
    if (!existing) {
      throw new NotFoundException('Chương trình khuyến mãi không tồn tại');
    }

    if (dto.code && dto.code !== existing.code) {
      const duplicate = await this.prisma.extended.promotionCampaign.findUnique(
        { where: { code: dto.code }, select: { id: true } },
      );
      if (duplicate) {
        throw new ConflictException(`Mã chương trình "${dto.code}" đã tồn tại`);
      }
    }

    const nextStart = dto.startDate
      ? new Date(dto.startDate)
      : existing.startDate;
    const nextEnd = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    if (nextEnd <= nextStart) {
      throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    }
    if (dto.isActive === true && nextEnd <= new Date()) {
      throw new BadRequestException(
        'Chương trình khuyến mãi đã hết hạn. Vui lòng cập nhật ngày kết thúc mới trước khi bật lại.',
      );
    }

    if (dto.productDiscounts) {
      await this.assertProductsExist(
        dto.productDiscounts.map((item) => item.productId),
      );
    }

    const updated = await this.prisma.extendedTransaction(async (tx) => {
      // Nếu có gửi danh sách sản phẩm giảm giá mới: xóa mềm sản phẩm bị gỡ và upsert các sản phẩm giữ lại
      if (dto.productDiscounts !== undefined) {
        const now = new Date();
        const targetProductIds = dto.productDiscounts.map((pd) => pd.productId);

        await tx.promotionProductDiscount.updateMany({
          where: {
            campaignId: id,
            deletedAt: null,
            ...(targetProductIds.length > 0
              ? { productId: { notIn: targetProductIds } }
              : {}),
          },
          data: { deletedAt: now },
        });

        for (const pd of dto.productDiscounts) {
          await tx.promotionProductDiscount.upsert({
            where: {
              campaignId_productId: {
                campaignId: id,
                productId: pd.productId,
              },
            },
            create: {
              campaignId: id,
              productId: pd.productId,
              discountType: pd.discountType,
              discountValue: pd.discountValue,
              maxDiscountAmount: pd.maxDiscountAmount ?? null,
            },
            update: {
              discountType: pd.discountType,
              discountValue: pd.discountValue,
              maxDiscountAmount: pd.maxDiscountAmount ?? null,
              deletedAt: null,
            },
          });
        }
      }

      // Nếu có gửi bậc giảm hóa đơn mới: xóa mềm các bậc cũ và thêm lại bộ bậc mới
      if (dto.invoiceTiers !== undefined) {
        await tx.promotionInvoiceTier.updateMany({
          where: { campaignId: id, deletedAt: null },
          data: { deletedAt: new Date() },
        });
        if (dto.invoiceTiers.length > 0) {
          await tx.promotionInvoiceTier.createMany({
            data: dto.invoiceTiers.map((tier) => ({
              campaignId: id,
              tierName: tier.tierName,
              invoiceType: tier.invoiceType,
              minOrderAmount: tier.minOrderAmount,
              maxOrderAmount: tier.maxOrderAmount ?? null,
              discountType: tier.discountType,
              discountValue: tier.discountValue,
              maxDiscountAmount: tier.maxDiscountAmount ?? null,
            })),
          });
        }
      }

      return tx.promotionCampaign.update({
        where: { id },
        data: {
          ...(dto.code !== undefined ? { code: dto.code } : {}),
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description }
            : {}),
          ...(dto.year !== undefined ? { year: dto.year } : {}),
          ...(dto.season !== undefined ? { season: dto.season } : {}),
          ...(dto.startDate !== undefined
            ? { startDate: new Date(dto.startDate) }
            : {}),
          ...(dto.endDate !== undefined
            ? { endDate: new Date(dto.endDate) }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
        include: CAMPAIGN_DETAIL_INCLUDE,
      });
    });

    this.emitUpdated(updated.id);
    // Trả về chiến dịch khuyến mãi sau khi đã cập nhật
    return formatCampaignDetail(updated);
  }

  // Bật hoặc tắt nhanh trạng thái hoạt động của một chiến dịch khuyến mãi
  async toggleActive(id: string, isActive: boolean) {
    const existing = await this.prisma.extended.promotionCampaign.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, endDate: true, status: true },
    });
    if (!existing) {
      throw new NotFoundException('Chương trình khuyến mãi không tồn tại');
    }

    const now = new Date();
    const isExpired = Boolean(existing.endDate && new Date(existing.endDate) <= now);
    if (isActive && isExpired) {
      throw new BadRequestException(
        'Chương trình khuyến mãi đã hết hạn. Vui lòng thiết lập lại ngày kết thúc mới trước khi mở lại.',
      );
    }

    const updated = await this.prisma.extended.promotionCampaign.update({
      where: { id },
      data: {
        isActive,
        status: isActive
          ? PromotionStatus.active
          : isExpired
            ? PromotionStatus.expired
            : PromotionStatus.inactive,
      },
      include: CAMPAIGN_DETAIL_INCLUDE,
    });
    this.emitUpdated(updated.id);
    // Trả về chi tiết chiến dịch khuyến mãi với trạng thái bật/tắt mới
    return formatCampaignDetail(updated);
  }

  // Xóa mềm một chiến dịch khuyến mãi và đổi mã lưu trữ để giải phóng mã code gốc
  async removeCampaign(id: string) {
    const existing = await this.prisma.extended.promotionCampaign.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, code: true },
    });
    if (!existing) {
      throw new NotFoundException('Chương trình khuyến mãi không tồn tại');
    }

    const now = new Date();
    const archivedCode = `${existing.code.slice(0, 32)}-DEL-${Date.now()}`;
    const deleted = await this.prisma.extended.promotionCampaign.update({
      where: { id },
      data: {
        code: archivedCode,
        isActive: false,
        status: PromotionStatus.inactive,
        deletedAt: now,
      },
    });
    this.emitUpdated(id);
    // Trả về bản ghi chiến dịch đã được đánh dấu xóa mềm
    return deleted;
  }

  // Kiểm tra tất cả sản phẩm được gắn vào chiến dịch đều tồn tại và chưa bị xóa
  private async assertProductsExist(productIds: string[]) {
    if (!productIds.length) return;
    const unique = [...new Set(productIds)];
    const count = await this.prisma.extended.product.count({
      where: { id: { in: unique }, deletedAt: null },
    });
    if (count !== unique.length) {
      throw new BadRequestException(
        'Có sản phẩm được chọn không tồn tại hoặc đã bị xóa',
      );
    }
  }
}
