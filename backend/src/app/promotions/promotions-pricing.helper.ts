import { DiscountType, Prisma } from '@prisma/client';

export interface ActiveProductDiscountRule {
  id: string;
  campaignId: string;
  productId: string;
  discountType: DiscountType;
  discountValue: Prisma.Decimal;
  maxDiscountAmount: Prisma.Decimal | null;
}

export interface ActiveInvoiceTierRule {
  id: string;
  campaignId: string;
  tierName: string;
  invoiceType: string;
  minOrderAmount: Prisma.Decimal;
  maxOrderAmount: Prisma.Decimal | null;
  discountType: DiscountType;
  discountValue: Prisma.Decimal;
  maxDiscountAmount: Prisma.Decimal | null;
}

export interface ActiveCampaignRecord {
  id: string;
  code: string;
  name: string;
  year: number;
  season: string | null;
  startDate: Date;
  endDate: Date;
  productDiscounts: ActiveProductDiscountRule[];
  invoiceTiers: ActiveInvoiceTierRule[];
}

export interface AppliedProductPromotion {
  productId: string;
  campaignId: string;
  campaignCode: string;
  campaignName: string;
  year: number;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  originalAmount: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  finalAmount: Prisma.Decimal;
}

export interface AppliedInvoiceTier {
  tierId: string;
  campaignId: string;
  campaignCode: string;
  campaignName: string;
  tierName: string;
  invoiceType: string;
  minOrderAmount: number;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  discountAmount: Prisma.Decimal;
}

export interface NextInvoiceTierHint {
  tierName: string;
  invoiceType: string;
  campaignName: string;
  minOrderAmount: number;
  shortfall: number;
  discountType: DiscountType;
  discountValue: number;
}

export interface CartPromotionEvaluation {
  productPromoDiscount: Prisma.Decimal;
  invoiceTierDiscount: Prisma.Decimal;
  amountAfterProductPromo: Prisma.Decimal;
  amountAfterInvoiceTier: Prisma.Decimal;
  appliedProductPromos: AppliedProductPromotion[];
  appliedInvoiceTier: AppliedInvoiceTier | null;
  nextInvoiceTier: NextInvoiceTierHint | null;
}

export function computeDecimalDiscount(
  baseAmount: Prisma.Decimal,
  discountType: DiscountType,
  discountValue: Prisma.Decimal | number,
  maxDiscountAmount?: Prisma.Decimal | number | null,
): Prisma.Decimal {
  if (baseAmount.lte(0)) return new Prisma.Decimal(0);
  const valueDec = new Prisma.Decimal(discountValue);
  let discount =
    discountType === DiscountType.percentage
      ? baseAmount.mul(valueDec).div(100)
      : valueDec;

  if (maxDiscountAmount !== null && maxDiscountAmount !== undefined) {
    const cap = new Prisma.Decimal(maxDiscountAmount);
    if (cap.gt(0) && discount.gt(cap)) {
      discount = cap;
    }
  }
  if (discount.gt(baseAmount)) {
    discount = baseAmount;
  }
  if (discount.lt(0)) {
    return new Prisma.Decimal(0);
  }
  return discount.toDecimalPlaces(2);
}

/**
 * Tìm mức khuyến mãi sản phẩm tốt nhất cho 1 sản phẩm từ các chương trình năm đang kích hoạt.
 * Sản phẩm KHÔNG có trong danh sách của bất kỳ chương trình kích hoạt nào sẽ trả về `null` (không giảm).
 */
export function pickBestProductPromotion(
  productId: string,
  lineAmount: Prisma.Decimal,
  campaigns: ActiveCampaignRecord[],
): AppliedProductPromotion | null {
  let best: AppliedProductPromotion | null = null;
  for (const campaign of campaigns) {
    const rule = campaign.productDiscounts.find(
      (d) => d.productId === productId,
    );
    if (!rule) continue;

    const discountAmount = computeDecimalDiscount(
      lineAmount,
      rule.discountType,
      rule.discountValue,
      rule.maxDiscountAmount,
    );
    if (discountAmount.lte(0)) continue;

    if (!best || discountAmount.gt(best.discountAmount)) {
      best = {
        productId,
        campaignId: campaign.id,
        campaignCode: campaign.code,
        campaignName: campaign.name,
        year: campaign.year,
        discountType: rule.discountType,
        discountValue: Number(rule.discountValue),
        maxDiscountAmount: rule.maxDiscountAmount
          ? Number(rule.maxDiscountAmount)
          : null,
        originalAmount: lineAmount,
        discountAmount,
        finalAmount: lineAmount.minus(discountAmount),
      };
    }
  }
  return best;
}

/**
 * Chọn bậc Mức loại & Mức tiền Hoá đơn cao nhất thỏa mãn tổng tiền sau KM SP,
 * đồng thời gợi ý bậc tiếp theo nếu khách sắp chạm ngưỡng.
 */
export function evaluateInvoiceTier(
  amountAfterProductPromo: Prisma.Decimal,
  campaigns: ActiveCampaignRecord[],
): {
  applied: AppliedInvoiceTier | null;
  nextHint: NextInvoiceTierHint | null;
} {
  if (amountAfterProductPromo.lte(0)) {
    return { applied: null, nextHint: null };
  }

  let bestApplied: AppliedInvoiceTier | null = null;
  let nearestNext: NextInvoiceTierHint | null = null;

  for (const campaign of campaigns) {
    for (const tier of campaign.invoiceTiers) {
      const meetsMin = amountAfterProductPromo.gte(tier.minOrderAmount);
      const meetsMax =
        !tier.maxOrderAmount ||
        amountAfterProductPromo.lte(tier.maxOrderAmount);

      if (meetsMin && meetsMax) {
        const discountAmount = computeDecimalDiscount(
          amountAfterProductPromo,
          tier.discountType,
          tier.discountValue,
          tier.maxDiscountAmount,
        );
        if (
          discountAmount.gt(0) &&
          (!bestApplied || discountAmount.gt(bestApplied.discountAmount))
        ) {
          bestApplied = {
            tierId: tier.id,
            campaignId: campaign.id,
            campaignCode: campaign.code,
            campaignName: campaign.name,
            tierName: tier.tierName,
            invoiceType: tier.invoiceType,
            minOrderAmount: Number(tier.minOrderAmount),
            discountType: tier.discountType,
            discountValue: Number(tier.discountValue),
            maxDiscountAmount: tier.maxDiscountAmount
              ? Number(tier.maxDiscountAmount)
              : null,
            discountAmount,
          };
        }
      } else if (!meetsMin) {
        const shortfall = Number(
          tier.minOrderAmount.minus(amountAfterProductPromo).toDecimalPlaces(2),
        );
        if (
          shortfall > 0 &&
          (!nearestNext || shortfall < nearestNext.shortfall)
        ) {
          nearestNext = {
            tierName: tier.tierName,
            invoiceType: tier.invoiceType,
            campaignName: campaign.name,
            minOrderAmount: Number(tier.minOrderAmount),
            shortfall,
            discountType: tier.discountType,
            discountValue: Number(tier.discountValue),
          };
        }
      }
    }
  }

  return { applied: bestApplied, nextHint: nearestNext };
}

export function evaluateCartPromotions(
  items: Array<{ productId: string; amount: Prisma.Decimal }>,
  campaigns: ActiveCampaignRecord[],
): CartPromotionEvaluation {
  const appliedProductPromos: AppliedProductPromotion[] = [];
  let productPromoDiscount = new Prisma.Decimal(0);
  let subtotal = new Prisma.Decimal(0);

  for (const item of items) {
    subtotal = subtotal.plus(item.amount);
    const promo = pickBestProductPromotion(
      item.productId,
      item.amount,
      campaigns,
    );
    if (promo) {
      productPromoDiscount = productPromoDiscount.plus(promo.discountAmount);
      appliedProductPromos.push(promo);
    }
  }

  const amountAfterProductPromo = Prisma.Decimal.max(
    new Prisma.Decimal(0),
    subtotal.minus(productPromoDiscount),
  );

  const { applied: appliedInvoiceTier, nextHint: nextInvoiceTier } =
    evaluateInvoiceTier(amountAfterProductPromo, campaigns);

  const invoiceTierDiscount = appliedInvoiceTier
    ? appliedInvoiceTier.discountAmount
    : new Prisma.Decimal(0);

  const amountAfterInvoiceTier = Prisma.Decimal.max(
    new Prisma.Decimal(0),
    amountAfterProductPromo.minus(invoiceTierDiscount),
  );

  return {
    productPromoDiscount,
    invoiceTierDiscount,
    amountAfterProductPromo,
    amountAfterInvoiceTier,
    appliedProductPromos,
    appliedInvoiceTier,
    nextInvoiceTier,
  };
}
