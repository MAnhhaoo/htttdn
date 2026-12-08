import { BadRequestException, ConflictException, NotFoundException } from '../../errors/http.error';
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
>;export class PromotionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime?: RealtimeService,
  ) {}

  private emitUpdated(campaignId: string) {
    const payload = { campaignId };
    this.realtime?.emitToCatalog('promotion:updated', payload);
    this.realtime?.emitToAdmins('promotion:updated', payload);
  }

  async loadActiveCampaigns(
    db: PromotionDbClient = this.prisma
      .extended as unknown as PromotionDbClient,
    now = new Date(),
  ): Promise<ActiveCampaignRecord[]> {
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

    invoiceTiers.sort((a, b) => a.minOrderAmount - b.minOrderAmount);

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

    return {
      list: campaigns.map((c) => formatCampaignDetail(c)),
      availableYears: yearGroups.map((y) => y.year),
    };
  }

  async getCampaignById(id: string) {
    const campaign = await this.prisma.extended.promotionCampaign.findFirst({
      where: { id, deletedAt: null },
      include: CAMPAIGN_DETAIL_INCLUDE,
    });
    if (!campaign) {
      throw new NotFoundException('Chương trình khuyến mãi không tồn tại');
    }
    return formatCampaignDetail(campaign);
  }

  async createCampaign(dto: CreatePromotionCampaignDto, adminId: string) {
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
    return formatCampaignDetail(created);
  }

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

    if (dto.productDiscounts) {
      await this.assertProductsExist(
        dto.productDiscounts.map((item) => item.productId),
      );
    }

    const updated = await this.prisma.extendedTransaction(async (tx) => {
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
    return formatCampaignDetail(updated);
  }

  async toggleActive(id: string, isActive: boolean) {
    const existing = await this.prisma.extended.promotionCampaign.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Chương trình khuyến mãi không tồn tại');
    }

    const updated = await this.prisma.extended.promotionCampaign.update({
      where: { id },
      data: {
        isActive,
        status: isActive ? PromotionStatus.active : PromotionStatus.inactive,
      },
      include: CAMPAIGN_DETAIL_INCLUDE,
    });
    this.emitUpdated(updated.id);
    return formatCampaignDetail(updated);
  }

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
    return deleted;
  }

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
