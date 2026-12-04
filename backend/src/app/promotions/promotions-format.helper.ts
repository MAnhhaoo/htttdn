import { Prisma } from '@prisma/client';
import { computeDecimalDiscount } from './promotions-pricing.helper';

export const CAMPAIGN_DETAIL_INCLUDE = {
  admin: { select: { id: true, fullName: true } },
  productDiscounts: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' as const },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          category: { select: { id: true, name: true } },
          vendor: { select: { id: true, storeName: true, fullName: true } },
          colors: {
            where: { deletedAt: null },
            take: 1,
            select: {
              imageUrls: true,
              variants: {
                where: { deletedAt: null },
                orderBy: { price: 'asc' as const },
                take: 1,
                select: { price: true, stock: true },
              },
            },
          },
        },
      },
    },
  },
  invoiceTiers: {
    where: { deletedAt: null },
    orderBy: { minOrderAmount: 'asc' as const },
  },
  vouchers: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
    select: {
      id: true,
      code: true,
      name: true,
      scope: true,
      discountType: true,
      discountValue: true,
      minOrderAmount: true,
      maxDiscountAmount: true,
      quantity: true,
      usedQuantity: true,
      perUserLimit: true,
      startDate: true,
      endDate: true,
      status: true,
    },
  },
} satisfies Prisma.PromotionCampaignInclude;

export type CampaignDetailRecord = Prisma.PromotionCampaignGetPayload<{
  include: typeof CAMPAIGN_DETAIL_INCLUDE;
}>;

export function formatCampaignDetail(campaign: CampaignDetailRecord) {
  const productDiscounts = campaign.productDiscounts.map((pd) => {
    const basePrice = Number(pd.product.colors?.[0]?.variants?.[0]?.price ?? 0);
    const discountAmt = Number(
      computeDecimalDiscount(
        new Prisma.Decimal(basePrice),
        pd.discountType,
        pd.discountValue,
        pd.maxDiscountAmount,
      ),
    );
    return {
      id: pd.id,
      productId: pd.productId,
      discountType: pd.discountType,
      discountValue: Number(pd.discountValue),
      maxDiscountAmount: pd.maxDiscountAmount
        ? Number(pd.maxDiscountAmount)
        : null,
      productName: pd.product.name,
      categoryName: pd.product.category?.name || 'Khác',
      storeName:
        pd.product.vendor?.storeName ||
        pd.product.vendor?.fullName ||
        'Sàn MIVA',
      thumbnail: pd.product.colors?.[0]?.imageUrls?.[0] || null,
      originalPrice: basePrice,
      salePrice: Math.max(0, basePrice - discountAmt),
      discountPreview: discountAmt,
    };
  });

  return {
    ...campaign,
    productDiscounts,
    invoiceTiers: campaign.invoiceTiers.map((t) => ({
      ...t,
      minOrderAmount: Number(t.minOrderAmount),
      maxOrderAmount: t.maxOrderAmount ? Number(t.maxOrderAmount) : null,
      discountValue: Number(t.discountValue),
      maxDiscountAmount: t.maxDiscountAmount
        ? Number(t.maxDiscountAmount)
        : null,
    })),
    summary: {
      productDiscountCount: productDiscounts.length,
      invoiceTierCount: campaign.invoiceTiers.length,
      voucherCount: campaign.vouchers.length,
    },
  };
}
