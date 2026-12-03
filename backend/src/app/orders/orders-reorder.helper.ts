import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  ProductStatus,
  VoucherScope,
  VoucherStatus,
} from '@prisma/client';
import type { OrdersDeps } from './orders.types';

export async function executeReorder(
  deps: OrdersDeps,
  clientId: string,
  rawOrderIds: string[],
) {
  const uniqueOrderIds = [...new Set(rawOrderIds)];
  const orders = await deps.prisma.extended.order.findMany({
    where: { id: { in: uniqueOrderIds }, clientId },
    include: {
      details: {
        include: {
          productVariant: {
            select: {
              id: true,
              stock: true,
              deletedAt: true,
              productColor: {
                select: {
                  deletedAt: true,
                  product: {
                    select: {
                      id: true,
                      name: true,
                      vendorId: true,
                      status: true,
                      deletedAt: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      payment: { select: { method: true } },
      voucherDetails: {
        where: { productId: null, reversedAt: null },
        include: { voucher: true },
        orderBy: { sequence: 'asc' },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  if (orders.length !== uniqueOrderIds.length) {
    throw new NotFoundException(
      'Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập',
    );
  }
  if (orders.some((o) => o.status !== OrderStatus.completed)) {
    throw new BadRequestException('Chỉ có thể mua lại đơn hàng đã hoàn thành');
  }

  const variantRequests = new Map<
    string,
    {
      quantity: number;
      productName: string;
      variant: (typeof orders)[number]['details'][number]['productVariant'];
    }
  >();
  for (const order of orders) {
    for (const detail of order.details) {
      const existing = variantRequests.get(detail.productVariantId);
      if (existing) {
        existing.quantity += detail.quantity;
      } else {
        variantRequests.set(detail.productVariantId, {
          quantity: detail.quantity,
          productName:
            detail.productName ||
            detail.productVariant?.productColor?.product?.name ||
            'Sản phẩm',
          variant: detail.productVariant,
        });
      }
    }
  }

  const skippedItems: Array<{ productName: string; reason: string }> = [];
  const adjustedItems: Array<{
    productName: string;
    requested: number;
    adjusted: number;
  }> = [];
  const validItems: Array<{
    productVariantId: string;
    quantity: number;
    vendorId: string;
  }> = [];

  for (const [productVariantId, req] of variantRequests.entries()) {
    const variant = req.variant;
    const product = variant?.productColor?.product;
    const isSellable =
      Boolean(variant) &&
      !variant.deletedAt &&
      !variant.productColor.deletedAt &&
      Boolean(product) &&
      !product.deletedAt &&
      product.status === ProductStatus.active;

    if (!isSellable) {
      skippedItems.push({
        productName: req.productName,
        reason: 'Sản phẩm đã ngừng kinh doanh',
      });
      continue;
    }
    if (variant.stock <= 0) {
      skippedItems.push({
        productName: req.productName,
        reason: 'Sản phẩm hiện đã hết hàng',
      });
      continue;
    }

    const finalQty = Math.min(req.quantity, variant.stock);
    if (finalQty < req.quantity) {
      adjustedItems.push({
        productName: req.productName,
        requested: req.quantity,
        adjusted: finalQty,
      });
    }
    validItems.push({
      productVariantId,
      quantity: finalQty,
      vendorId: product.vendorId || 'platform',
    });
  }

  if (!validItems.length) {
    throw new BadRequestException(
      'Tất cả sản phẩm trong đơn hàng cũ hiện đã hết hàng hoặc ngừng kinh doanh',
    );
  }

  const cart = await deps.prisma.extended.cart.upsert({
    where: { clientId },
    create: { clientId },
    update: { deletedAt: null },
    select: { id: true },
  });
  const cartItems = await Promise.all(
    validItems.map((item) =>
      deps.prisma.extended.cartItem.upsert({
        where: {
          cartId_productVariantId: {
            cartId: cart.id,
            productVariantId: item.productVariantId,
          },
        },
        create: {
          cartId: cart.id,
          productVariantId: item.productVariantId,
          quantity: item.quantity,
        },
        update: { quantity: item.quantity, deletedAt: null },
        select: { id: true },
      }),
    ),
  );

  const now = new Date();
  const validVendorSet = new Set(validItems.map((i) => i.vendorId));
  const uniqueVouchers = new Map<
    string,
    (typeof orders)[number]['voucherDetails'][number]['voucher']
  >();
  for (const order of orders) {
    for (const vd of order.voucherDetails || []) {
      if (vd.voucher && !uniqueVouchers.has(vd.voucher.id)) {
        uniqueVouchers.set(vd.voucher.id, vd.voucher);
      }
    }
  }
  const voucherIds = [...uniqueVouchers.keys()];
  const usageGroups = voucherIds.length
    ? await deps.prisma.extended.voucherDetail.groupBy({
        by: ['voucherId'],
        where: {
          voucherId: { in: voucherIds },
          order: { clientId },
          reversedAt: null,
        },
        _count: { _all: true },
      })
    : [];
  const usedByClient = new Map<string, number>(
    usageGroups.map((g) => [g.voucherId, g._count._all ?? 0]),
  );

  const vendorVoucherMap = new Map<string, string[]>();
  let platformVoucherCode: string | null = null;
  const expiredVoucherCodes: string[] = [];

  for (const voucher of uniqueVouchers.values()) {
    const usedCount = usedByClient.get(voucher.id) ?? 0;
    const isStillValid =
      !voucher.deletedAt &&
      voucher.status === VoucherStatus.active &&
      voucher.startDate <= now &&
      voucher.endDate >= now &&
      voucher.usedQuantity < voucher.quantity &&
      usedCount < voucher.perUserLimit;

    if (!isStillValid) {
      expiredVoucherCodes.push(voucher.code);
      continue;
    }
    if (voucher.scope === VoucherScope.platform) {
      if (!platformVoucherCode) platformVoucherCode = voucher.code;
    } else if (voucher.vendorId && validVendorSet.has(voucher.vendorId)) {
      const list = vendorVoucherMap.get(voucher.vendorId) || [];
      if (list.length === 0) {
        list.push(voucher.code);
        vendorVoucherMap.set(voucher.vendorId, list);
      }
    }
  }

  const primaryOrder = orders[0];
  return {
    cartItemIds: cartItems.map((ci) => ci.id),
    paymentMethod: primaryOrder.payment?.method || PaymentMethod.cod,
    shippingSnapshot: {
      receiverName: primaryOrder.receiverName || '',
      receiverPhone: primaryOrder.receiverPhone || '',
      shippingAddress: primaryOrder.shippingAddress || '',
      notes: primaryOrder.notes || null,
    },
    voucherSelections: Array.from(vendorVoucherMap.entries()).map(
      ([vendorId, codes]) => ({ vendorId, codes }),
    ),
    platformVoucherCode,
    warnings: { skippedItems, adjustedItems, expiredVoucherCodes },
  };
}
