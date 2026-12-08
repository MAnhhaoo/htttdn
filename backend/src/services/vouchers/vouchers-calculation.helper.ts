import { BadRequestException } from '../../errors/http.error';
import {
  DiscountType,
  Prisma,
  ProductStatus,
  VoucherScope,
  VoucherStatus,
} from '@prisma/client';
import {
  type ActiveCampaignRecord,
  evaluateCartPromotions,
} from '../promotions/promotions-pricing.helper';

export type VoucherDatabaseClient = Pick<
  Prisma.TransactionClient,
  'productVariant' | 'voucher' | 'voucherDetail'
>;

export type VoucherApplication = {
  voucherId: string;
  code: string;
  scope: VoucherScope;
  eligibleAmount: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  sequence: number;
  expectedUsedQuantity: number;
};

export const VOUCHER_DETAILS_INCLUDE = {
  campaign: {
    select: {
      id: true,
      code: true,
      name: true,
      year: true,
      isActive: true,
      status: true,
    },
  },
  details: {
    where: { productId: { not: null }, orderId: null, reversedAt: null },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          categoryId: true,
          category: {
            select: { id: true, name: true, slug: true },
          },
        },
      },
    },
  },
} satisfies Prisma.VoucherInclude;

export function enrichVoucher<
  T extends {
    details?: Array<{
      product?: {
        categoryId?: string | null;
        category?: { id: string; name: string; slug: string } | null;
      } | null;
    }>;
  },
>(voucher: T) {
  const categoryMap = new Map<
    string,
    { id: string; name: string; slug: string }
  >();
  for (const detail of voucher.details ?? []) {
    const cat = detail.product?.category;
    if (cat?.id && !categoryMap.has(cat.id)) {
      categoryMap.set(cat.id, cat);
    }
  }
  const categories = Array.from(categoryMap.values());
  return {
    ...voucher,
    categoryIds: categories.map((c) => c.id),
    categories,
  };
}

export async function calculateVoucherDiscounts(
  codes: string[],
  userId: string,
  requestedItems: Array<{
    productVariantId: string;
    quantity: number;
  }>,
  db: VoucherDatabaseClient,
  plannedUses = new Map<string, number>(),
  activeCampaigns: ActiveCampaignRecord[] = [],
) {
  const normalizedCodes = [
    ...new Set(codes.map((code) => code.trim().toUpperCase())),
  ];
  if (normalizedCodes.length !== codes.length) {
    throw new BadRequestException('Voucher bị trùng lặp');
  }

  const [variants, vouchers] = await Promise.all([
    db.productVariant.findMany({
      where: {
        id: {
          in: requestedItems.map((item) => item.productVariantId),
        },
        deletedAt: null,
      },
      select: {
        id: true,
        productColorId: true,
        size: true,
        stock: true,
        price: true,
        deletedAt: true,
        productColor: {
          select: {
            id: true,
            productId: true,
            color: true,
            imageUrls: true,
            deletedAt: true,
            product: {
              select: {
                id: true,
                vendorId: true,
                categoryId: true,
                name: true,
                slug: true,
                status: true,
                deletedAt: true,
                category: { select: { deletedAt: true } },
                vendor: {
                  select: {
                    status: true,
                    approvalStatus: true,
                    deletedAt: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
    normalizedCodes.length > 0
      ? db.voucher.findMany({
          where: { code: { in: normalizedCodes }, deletedAt: null },
          include: {
            details: {
              where: {
                productId: { not: null },
                orderId: null,
                reversedAt: null,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);
  if (variants.length !== requestedItems.length) {
    throw new BadRequestException('Có biến thể sản phẩm không tồn tại');
  }

  const variantMap = new Map(variants.map((v) => [v.id, v]));
  const items = requestedItems.map((requested) => {
    const variant = variantMap.get(requested.productVariantId)!;
    const prod = variant.productColor
      .product as typeof variant.productColor.product & {
      category?: { deletedAt?: Date | null } | null;
      vendor?: {
        status?: string;
        approvalStatus?: string;
        deletedAt?: Date | null;
      } | null;
    };
    const isVendorInvalid =
      Boolean(prod.vendor) &&
      (prod.vendor?.deletedAt != null ||
        (prod.vendor?.status !== undefined &&
          prod.vendor.status !== 'active') ||
        (prod.vendor?.approvalStatus !== undefined &&
          prod.vendor.approvalStatus !== 'approved'));
    if (
      variant.stock < requested.quantity ||
      variant.productColor.deletedAt ||
      prod.deletedAt ||
      prod.status !== ProductStatus.active ||
      prod.category?.deletedAt != null ||
      isVendorInvalid
    ) {
      throw new BadRequestException(
        'Sản phẩm không còn hợp lệ hoặc không đủ tồn kho',
      );
    }
    return {
      ...requested,
      variant,
      amount: variant.price.mul(requested.quantity),
    };
  });

  if (vouchers.length !== normalizedCodes.length) {
    throw new BadRequestException('Voucher không tồn tại');
  }

  const now = new Date();
  const scopes = new Set<VoucherScope>();
  const ordered = [...vouchers].sort((left, right) =>
    left.scope === right.scope
      ? 0
      : left.scope === VoucherScope.vendor
        ? -1
        : 1,
  );

  const usageGroups =
    ordered.length > 0
      ? await db.voucherDetail.groupBy({
          by: ['voucherId'],
          where: {
            voucherId: { in: ordered.map((v) => v.id) },
            order: { clientId: userId },
            reversedAt: null,
          },
          _count: { _all: true },
        })
      : [];
  const usedByCustomerMap = new Map<string, number>(
    usageGroups.map((group) => [group.voucherId, group._count._all ?? 0]),
  );

  const subtotal = items.reduce(
    (sum, item) => sum.plus(item.amount),
    new Prisma.Decimal(0),
  );
  const promoEval = evaluateCartPromotions(
    items.map((item) => ({
      productId: item.variant.productColor.productId,
      amount: item.amount,
    })),
    activeCampaigns,
  );
  const productPromoDiscount = promoEval.productPromoDiscount;
  const invoiceTierDiscount = promoEval.invoiceTierDiscount;
  let remaining = promoEval.amountAfterInvoiceTier;
  const applications: VoucherApplication[] = [];

  for (const voucher of ordered) {
    if (scopes.has(voucher.scope)) {
      throw new BadRequestException('Mỗi loại chỉ được dùng một voucher');
    }
    scopes.add(voucher.scope);

    if (
      voucher.status !== VoucherStatus.active ||
      voucher.startDate > now ||
      voucher.endDate < now ||
      voucher.usedQuantity + (plannedUses.get(voucher.id) || 0) >=
        voucher.quantity
    ) {
      throw new BadRequestException(
        `Voucher ${voucher.code} không còn hiệu lực`,
      );
    }

    const usedByCustomer = usedByCustomerMap.get(voucher.id) ?? 0;
    if (
      usedByCustomer + (plannedUses.get(voucher.id) || 0) >=
      voucher.perUserLimit
    ) {
      throw new BadRequestException(
        `Bạn đã hết lượt dùng voucher ${voucher.code}`,
      );
    }

    const productIds = new Set(
      voucher.details.flatMap((detail) =>
        detail.productId && !detail.reversedAt ? [detail.productId] : [],
      ),
    );
    const isAllPlatform =
      voucher.scope === VoucherScope.platform && productIds.size === 0;
    const eligibleItems = isAllPlatform
      ? items
      : items.filter((item) =>
          productIds.has(item.variant.productColor.productId),
        );
    const originalEligible = eligibleItems.reduce(
      (sum, item) => sum.plus(item.amount),
      new Prisma.Decimal(0),
    );

    if (originalEligible.isZero()) {
      throw new BadRequestException(
        `Giỏ hàng không có sản phẩm áp dụng voucher ${voucher.code}`,
      );
    }
    if (
      voucher.minOrderAmount &&
      originalEligible.lessThan(voucher.minOrderAmount)
    ) {
      throw new BadRequestException(
        `Chưa đạt giá trị tối thiểu của voucher ${voucher.code}`,
      );
    }

    const discountBase = isAllPlatform
      ? remaining
      : Prisma.Decimal.min(remaining, originalEligible);
    let discount =
      voucher.discountType === DiscountType.percentage
        ? discountBase.mul(voucher.discountValue).div(100)
        : new Prisma.Decimal(voucher.discountValue);

    if (
      voucher.maxDiscountAmount &&
      discount.greaterThan(voucher.maxDiscountAmount)
    ) {
      discount = voucher.maxDiscountAmount;
    }
    if (discount.greaterThan(remaining)) discount = remaining;
    if (discount.greaterThan(discountBase)) discount = discountBase;
    discount = discount.toDecimalPlaces(2);
    remaining = remaining.minus(discount);
    applications.push({
      voucherId: voucher.id,
      code: voucher.code,
      scope: voucher.scope,
      eligibleAmount: discountBase,
      discountAmount: discount,
      sequence: applications.length + 1,
      expectedUsedQuantity:
        voucher.usedQuantity + (plannedUses.get(voucher.id) || 0),
    });
  }

  for (const application of applications) {
    plannedUses.set(
      application.voucherId,
      (plannedUses.get(application.voucherId) || 0) + 1,
    );
  }

  const voucherDiscount = promoEval.amountAfterInvoiceTier.minus(remaining);

  return {
    subtotalAmount: subtotal,
    productPromoDiscount,
    invoiceTierDiscount,
    voucherDiscount,
    discountAmount: subtotal.minus(remaining),
    totalAmount: remaining,
    appliedProductPromos: promoEval.appliedProductPromos,
    appliedInvoiceTier: promoEval.appliedInvoiceTier,
    nextInvoiceTier: promoEval.nextInvoiceTier,
    applications,
    items,
  };
}

export async function syncVoucherProductDetails(
  tx: Prisma.TransactionClient,
  voucherId: string,
  productIds: string[],
) {
  const existingDetails = await tx.voucherDetail.findMany({
    where: { voucherId, productId: { not: null }, orderId: null },
  });
  const targetProductIds = new Set(productIds);
  const existingByProductId = new Map<
    string,
    (typeof existingDetails)[number]
  >();
  for (const detail of existingDetails) {
    if (detail.productId) {
      existingByProductId.set(detail.productId, detail);
    }
  }

  const toReverseIds = existingDetails
    .filter(
      (d) =>
        d.productId !== null &&
        !targetProductIds.has(d.productId) &&
        d.reversedAt === null,
    )
    .map((d) => d.id);

  const toRestoreIds = existingDetails
    .filter(
      (d) =>
        d.productId !== null &&
        targetProductIds.has(d.productId) &&
        d.reversedAt !== null,
    )
    .map((d) => d.id);

  const newProductIds = productIds.filter(
    (pid) => !existingByProductId.has(pid),
  );

  if (toReverseIds.length > 0) {
    await tx.voucherDetail.updateMany({
      where: { id: { in: toReverseIds } },
      data: { reversedAt: new Date() },
    });
  }
  if (toRestoreIds.length > 0) {
    await tx.voucherDetail.updateMany({
      where: { id: { in: toRestoreIds } },
      data: { reversedAt: null },
    });
  }
  if (newProductIds.length > 0) {
    await tx.voucherDetail.createMany({
      data: newProductIds.map((productId) => ({ voucherId, productId })),
    });
  }
}
