import { ConflictException } from '../../errors/http.error';
import {
  OrderStatus,
  Prisma,
  ShipmentStatus,
  StockMovementType,
  SurveyTriggerType,
  VendorOrderStatus,
} from '@prisma/client';
import { PRODUCT_VARIANT_SUMMARY_SELECT } from '../../models/prisma-selects.model';
import type { OrderNotificationInput } from '../notifications/notifications.service';
import type { ActiveCampaignRecord } from '../promotions/promotions-pricing.helper';
import type { CheckoutDto } from '../../validators/order.validator';
import {
  pickNextShipperFromPool,
  type ShipperPoolState,
} from './order-assignment.helper';
import {
  createShipmentWithInitialEvent,
  type OrdersDeps,
  type OrderWithRelations,
} from './orders.types';

export type CartCheckoutItem = {
  id: string;
  productVariantId: string;
  quantity: number;
  productVariant: Prisma.ProductVariantGetPayload<{
    select: typeof PRODUCT_VARIANT_SUMMARY_SELECT;
  }>;
};

export async function createVendorOrderInTx(
  deps: OrdersDeps,
  tx: Prisma.TransactionClient,
  params: {
    batchCode: string;
    clientId: string;
    dto: CheckoutDto;
    vId: string;
    vendorItems: CartCheckoutItem[];
    voucherCodes: string[];
    activeCampaigns?: ActiveCampaignRecord[];
    yearMonth: string;
    sharedHandlingEmp: {
      id: string;
      fullName: string;
      employeeCode: string;
      department: string;
    } | null;
    shipperPool: ShipperPoolState;
  },
) {
  const {
    batchCode,
    clientId,
    dto,
    vId,
    vendorItems,
    voucherCodes,
    activeCampaigns = [],
    yearMonth,
    sharedHandlingEmp,
    shipperPool,
  } = params;

  const calculated = await deps.vouchersService.calculate(
    voucherCodes,
    clientId,
    vendorItems.map((item) => ({
      productVariantId: item.productVariantId,
      quantity: item.quantity,
    })),
    tx,
    new Map<string, number>(),
    activeCampaigns,
  );

  const zero = new Prisma.Decimal(0);
  const appliedProductPromos = calculated.appliedProductPromos ?? [];
  const appliedInvoiceTier = calculated.appliedInvoiceTier ?? null;
  const applications = calculated.applications ?? [];

  const hasPromoSummary =
    appliedProductPromos.length > 0 ||
    appliedInvoiceTier !== null ||
    applications.length > 0;

  const appliedPromotionSummary: Prisma.InputJsonValue | typeof Prisma.DbNull =
    hasPromoSummary
      ? {
          productPromos: appliedProductPromos.map((p) => ({
            productId: p.productId,
            campaignCode: p.campaignCode,
            campaignName: p.campaignName,
            discountType: p.discountType,
            discountValue: p.discountValue,
            discountAmount: Number(p.discountAmount),
          })),
          invoiceTier: appliedInvoiceTier
            ? {
                campaignCode: appliedInvoiceTier.campaignCode,
                campaignName: appliedInvoiceTier.campaignName,
                tierName: appliedInvoiceTier.tierName,
                invoiceType: appliedInvoiceTier.invoiceType,
                minOrderAmount: appliedInvoiceTier.minOrderAmount,
                discountAmount: Number(appliedInvoiceTier.discountAmount),
              }
            : null,
          vouchers: applications.map((a) => ({
            code: a.code,
            scope: a.scope,
            discountAmount: Number(a.discountAmount),
          })),
        }
      : Prisma.DbNull;

  const order = await tx.order.create({
    data: {
      batchCode,
      clientId,
      vendorId: vId !== 'platform' ? vId : null,
      assignedEmployeeId: sharedHandlingEmp?.id ?? null,
      subtotalAmount: calculated.subtotalAmount,
      productPromoDiscount: calculated.productPromoDiscount ?? zero,
      invoiceTierDiscount: calculated.invoiceTierDiscount ?? zero,
      voucherDiscount: calculated.voucherDiscount ?? zero,
      discountAmount: calculated.discountAmount,
      appliedPromotionSummary,
      shippingFee: 0,
      totalAmount: calculated.totalAmount,
      fulfillmentStatus: VendorOrderStatus.pending,
      receiverName: dto.receiverName,
      receiverPhone: dto.receiverPhone,
      shippingAddress: dto.shippingAddress,
      notes: dto.notes,
    },
  });

  await Promise.all(
    calculated.items.map(async (item) => {
      const changed = await tx.productVariant.updateMany({
        where: {
          id: item.productVariantId,
          deletedAt: null,
          stock: { gte: item.quantity },
        },
        data: { stock: { decrement: item.quantity } },
      });
      if (!changed.count) {
        throw new ConflictException(
          `Sản phẩm "${item.variant.productColor.product.name}" vừa thay đổi tồn kho, vui lòng thử lại`,
        );
      }
    }),
  );

  if (calculated.items.length > 0 && tx.stockMovement?.createMany) {
    await tx.stockMovement.createMany({
      data: calculated.items.map((item) => ({
        productVariantId: item.productVariantId,
        type: StockMovementType.sale,
        quantityChange: -item.quantity,
        previousStock: item.variant.stock,
        newStock: Math.max(0, item.variant.stock - item.quantity),
        referenceOrderId: order.id,
        actorRole: 'client',
        actorId: clientId,
        note: `Xuất bán theo đơn hàng #${order.orderCode}`,
      })),
    });
  }

  if (calculated.items.length > 0) {
    await tx.orderDetail.createMany({
      data: calculated.items.map((item) => ({
        orderId: order.id,
        productVariantId: item.productVariantId,
        quantity: item.quantity,
        price: item.variant.price,
        productName: item.variant.productColor.product.name,
        colorName: item.variant.productColor.color,
        sizeName: item.variant.size,
        imageUrl: item.variant.productColor.imageUrls[0],
      })),
    });
  }

  if (calculated.applications.length > 0) {
    await Promise.all(
      calculated.applications.map(async (application) => {
        const reserved = await tx.voucher.updateMany({
          where: {
            id: application.voucherId,
            usedQuantity: application.expectedUsedQuantity,
            quantity: { gt: application.expectedUsedQuantity },
            status: 'active',
          },
          data: { usedQuantity: { increment: 1 } },
        });
        if (!reserved.count) {
          throw new ConflictException('Voucher vừa hết lượt sử dụng');
        }
      }),
    );

    await tx.voucherDetail.createMany({
      data: calculated.applications.map((application) => ({
        voucherId: application.voucherId,
        orderId: order.id,
        eligibleAmount: application.eligibleAmount,
        discountAmount: application.discountAmount,
        sequence: application.sequence,
      })),
    });
  }

  const shipperEmp = pickNextShipperFromPool(shipperPool, {
    excludeEmployeeId: sharedHandlingEmp?.id,
  });

  const statusHistoryRows: Prisma.OrderStatusHistoryCreateManyInput[] = [
    { orderId: order.id, clientId, toStatus: OrderStatus.pending },
  ];
  if (sharedHandlingEmp) {
    statusHistoryRows.push({
      orderId: order.id,
      employeeId: sharedHandlingEmp.id,
      fromStatus: OrderStatus.pending,
      toStatus: OrderStatus.pending,
      note: `[Phân công tiếp nhận] Chuyên viên [${sharedHandlingEmp.fullName} / ${sharedHandlingEmp.employeeCode}] (${sharedHandlingEmp.department}) tiếp nhận đơn hàng để đối soát, xác nhận và chuyển giao cho Vendor`,
    });
  }
  if (shipperEmp) {
    statusHistoryRows.push({
      orderId: order.id,
      employeeId: shipperEmp.id,
      fromStatus: OrderStatus.pending,
      toStatus: OrderStatus.pending,
      note: `[Tự động phân công] Bưu tá [${shipperEmp.fullName} / ${shipperEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận đơn hàng`,
    });
  }

  await Promise.all([
    tx.payment.create({
      data: {
        orderId: order.id,
        method: dto.paymentMethod,
        amount: calculated.totalAmount,
      },
    }),
    tx.orderStatusHistory.createMany({ data: statusHistoryRows }),
    createShipmentWithInitialEvent(tx, {
      yearMonth,
      orderId: order.id,
      carrierId: shipperEmp ? shipperEmp.id : null,
      status: shipperEmp ? ShipmentStatus.assigned : ShipmentStatus.pending,
      shippingAddress: order.shippingAddress,
      receiverName: order.receiverName,
      receiverPhone: order.receiverPhone,
      notes: shipperEmp
        ? `Bưu tá tiếp nhận: ${shipperEmp.fullName} (${shipperEmp.employeeCode}) - Phòng Vận chuyển & Giao nhận`
        : sharedHandlingEmp
          ? `Chuyên viên điều phối phụ trách: ${sharedHandlingEmp.fullName} (${sharedHandlingEmp.employeeCode}) - ${sharedHandlingEmp.department}.`
          : 'Kiện hàng đang chờ tiếp nhận',
      eventLocation: 'Trung tâm điều phối MIVA Hub',
      eventDescription: shipperEmp
        ? `Đơn hàng mới tạo. Hệ thống tự động phân công bưu tá [${shipperEmp.fullName} / ${shipperEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận kiện hàng`
        : sharedHandlingEmp
          ? `Đơn hàng mới tạo. Hệ thống chuyển tới chuyên viên [${sharedHandlingEmp.fullName} / ${sharedHandlingEmp.employeeCode}] (Bộ phận Điều phối & Liên kết Vendor) tiếp nhận và kiểm duyệt`
          : 'Đơn hàng mới tạo, chờ Bộ phận Điều phối & Liên kết Vendor tiếp nhận',
      actorRole: 'system',
    }),
  ]);

  const surveyNotifications = await deps.surveysService.deliverForOrder(
    tx,
    order.id,
    SurveyTriggerType.after_checkout,
  );
  return {
    id: order.id,
    totalAmount: calculated.totalAmount,
    surveyNotifications,
  };
}

export function buildCheckoutNotifications(
  fullOrders: OrderWithRelations[],
): OrderNotificationInput[] {
  const notifs: OrderNotificationInput[] = [];
  for (const o of fullOrders) {
    const vendorIds = new Set<string>();
    if (o.vendorId) {
      vendorIds.add(o.vendorId);
    }
    for (const d of o.details || []) {
      const vId = d.productVariant?.productColor?.product?.vendorId;
      if (vId) vendorIds.add(vId);
    }
    for (const vendorId of vendorIds) {
      notifs.push({
        vendorId,
        title: `Đơn hàng mới #${o.orderCode}`,
        content: `Bạn có đơn hàng mới #${o.orderCode} từ khách hàng MIVA. Vui lòng kiểm tra và chuẩn bị hàng.`,
        data: {
          orderId: o.id,
          orderCode: o.orderCode,
          status: o.status,
          event: 'order_created',
        },
      });
    }
    if (o.assignedEmployeeId) {
      notifs.push({
        employeeId: o.assignedEmployeeId,
        title: `Đơn hàng mới được phân công #${o.orderCode}`,
        content: `Bạn vừa được phân công tiếp nhận và điều phối đơn hàng #${o.orderCode}.`,
        data: {
          orderId: o.id,
          orderCode: o.orderCode,
          status: o.status,
          event: 'order_assigned',
        },
      });
    }
    const notifiedCarriers = new Set<string>();
    for (const s of o.shipments || []) {
      if (
        s.carrierId &&
        s.carrierId !== o.assignedEmployeeId &&
        !notifiedCarriers.has(s.carrierId)
      ) {
        notifiedCarriers.add(s.carrierId);
        notifs.push({
          employeeId: s.carrierId,
          title: `Vận đơn mới #${s.trackingNumber || o.orderCode}`,
          content: `Bạn vừa được phân công phụ trách giao đơn hàng #${o.orderCode} (mã vận đơn ${s.trackingNumber}).`,
          data: {
            orderId: o.id,
            orderCode: o.orderCode,
            shipmentId: s.id,
            trackingNumber: s.trackingNumber,
            status: s.status,
            event: 'shipment_assigned',
          },
        });
      }
    }
  }
  return notifs;
}
