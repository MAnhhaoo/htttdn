import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  ShipmentStatus,
  StockMovementType,
  VendorOrderStatus,
} from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import {
  emitOrderRealtime,
  extractCancelRefundRequest,
  findHandlingCoordinatorId,
  hasEmployeeOrderPerm,
  orderInclude,
  type OrdersDeps,
  type OrderWithRelations,
} from './orders.types';

async function notifyRefundCoordinator(
  deps: OrdersDeps,
  updated: OrderWithRelations,
  type: 'cancel_refund_requested' | 'refund_requested',
  title: string,
  content: string,
) {
  const coordinatorId = findHandlingCoordinatorId(updated);
  if (!coordinatorId) return;
  deps.realtime.emitToUser(coordinatorId, 'order:updated', {
    orderId: updated.id,
    orderCode: updated.orderCode,
    type,
  });
  if (deps.notifications) {
    await deps.notifications.notifyOrderUpdates([
      {
        employeeId: coordinatorId,
        title,
        content,
        data: {
          orderId: updated.id,
          orderCode: updated.orderCode,
          status: updated.status,
          event: type,
        },
      },
    ]);
  }
}

export async function submitPrepaidCancelRequest(
  deps: OrdersDeps,
  current: OrderWithRelations,
  reason: string | undefined,
  user: UserInfo,
) {
  const existingReq = extractCancelRefundRequest(current.statusHistory);
  if (existingReq?.status === 'pending') {
    throw new BadRequestException(
      'Yêu cầu hủy đơn & hoàn tiền đã được gửi và đang chờ nhân viên điều phối xử lý',
    );
  }

  const reasonText =
    reason?.trim() || 'Khách hàng yêu cầu hủy đơn đã thanh toán trước';
  const updated = await deps.prisma.extendedTransaction(async (tx) => {
    await tx.orderStatusHistory.create({
      data: {
        orderId: current.id,
        clientId: user.userID,
        fromStatus: current.status,
        toStatus: current.status,
        note: `[YÊU CẦU HỦY & HOÀN TIỀN] ${reasonText}`,
      },
    });
    return tx.order.findUniqueOrThrow({
      where: { id: current.id },
      include: orderInclude,
    });
  });

  emitOrderRealtime(deps.realtime, updated, 'order:updated');
  await notifyRefundCoordinator(
    deps,
    updated,
    'cancel_refund_requested',
    `Yêu cầu hủy & hoàn tiền đơn #${updated.orderCode}`,
    `Khách hàng vừa gửi yêu cầu hủy đơn trả trước #${updated.orderCode}: "${reasonText}".`,
  );

  return {
    requested: true,
    type: 'cancel_refund',
    message:
      'Đã gửi yêu cầu hủy đơn & hoàn tiền tới nhân viên điều phối phụ trách.',
    order: updated,
  };
}

export async function requestOrderRefund(
  deps: OrdersDeps,
  id: string,
  reason: string | undefined,
  user: UserInfo,
) {
  const current = await deps.prisma.extended.order.findUnique({
    where: { id },
    include: orderInclude,
  });
  if (!current || current.clientId !== user.userID) {
    throw new NotFoundException('Đơn hàng không tồn tại');
  }
  if (current.status !== OrderStatus.completed) {
    throw new BadRequestException(
      'Chỉ có thể gửi yêu cầu hoàn tiền cho đơn hàng đã giao thành công',
    );
  }
  if (current.payment?.status === PaymentStatus.refunded) {
    throw new BadRequestException('Đơn hàng này đã được hoàn tiền trước đó');
  }
  if (current.payment?.status !== PaymentStatus.paid) {
    throw new BadRequestException('Đơn hàng chưa ghi nhận thanh toán');
  }
  const existingReq = extractCancelRefundRequest(current.statusHistory);
  if (existingReq?.status === 'pending') {
    throw new BadRequestException(
      'Yêu cầu hoàn tiền đã được gửi và đang chờ nhân viên điều phối xử lý',
    );
  }

  const reasonText =
    reason?.trim() || 'Khách hàng yêu cầu hoàn tiền sau khi nhận hàng';
  const updated = await deps.prisma.extendedTransaction(async (tx) => {
    await tx.orderStatusHistory.create({
      data: {
        orderId: id,
        clientId: user.userID,
        fromStatus: OrderStatus.completed,
        toStatus: OrderStatus.completed,
        note: `[YÊU CẦU HOÀN TIỀN] ${reasonText}`,
      },
    });
    return tx.order.findUniqueOrThrow({
      where: { id },
      include: orderInclude,
    });
  });

  emitOrderRealtime(deps.realtime, updated, 'order:updated');
  await notifyRefundCoordinator(
    deps,
    updated,
    'refund_requested',
    `Yêu cầu hoàn tiền đơn #${updated.orderCode}`,
    `Khách hàng vừa gửi yêu cầu hoàn tiền sau giao cho đơn #${updated.orderCode}: "${reasonText}".`,
  );

  return {
    requested: true,
    type: 'refund',
    message: 'Đã gửi yêu cầu hoàn tiền tới nhân viên điều phối phụ trách.',
    order: updated,
  };
}

async function approveCancelRefundInTx(
  tx: Prisma.TransactionClient,
  current: OrderWithRelations,
  actorData: { adminId?: string; employeeId?: string },
  note?: string,
) {
  if (
    current.status !== OrderStatus.pending &&
    current.status !== OrderStatus.confirmed &&
    current.status !== OrderStatus.processing
  ) {
    throw new BadRequestException(
      'Đơn hàng đã chuyển sang trạng thái vận chuyển hoặc hoàn tất, không thể duyệt hủy trước giao hàng',
    );
  }

  const claimed = await tx.order.updateMany({
    where: { id: current.id, status: current.status },
    data: { status: OrderStatus.cancelled, cancelledAt: new Date() },
  });
  if (!claimed.count) {
    throw new ConflictException(
      'Đơn hàng vừa thay đổi trạng thái, vui lòng tải lại và thử lại',
    );
  }

  if (current.payment) {
    const paidClaim = await tx.payment.updateMany({
      where: { orderId: current.id, status: PaymentStatus.paid },
      data: { status: PaymentStatus.refunded },
    });
    if (!paidClaim.count && current.payment.status === PaymentStatus.paid) {
      throw new ConflictException(
        'Yêu cầu hoàn tiền đã được xử lý bởi phiên làm việc khác',
      );
    }
  }

  if (current.fulfillmentStatus !== VendorOrderStatus.cancelled) {
    const restocked = await Promise.all(
      current.details.map((detail) =>
        tx.productVariant.update({
          where: { id: detail.productVariantId },
          data: { stock: { increment: detail.quantity } },
        }),
      ),
    );
    if (restocked.length > 0 && tx.stockMovement?.createMany) {
      await tx.stockMovement.createMany({
        data: current.details.map((detail, idx) => {
          const afterStock = restocked[idx]?.stock ?? detail.quantity;
          return {
            productVariantId: detail.productVariantId,
            type: StockMovementType.return_restock,
            quantityChange: detail.quantity,
            previousStock: Math.max(0, afterStock - detail.quantity),
            newStock: afterStock,
            referenceOrderId: current.id,
            actorRole: actorData.adminId ? 'admin' : 'employee',
            actorId: actorData.adminId ?? actorData.employeeId ?? null,
            note: `Hoàn tồn kho do duyệt hủy đơn trả trước #${current.orderCode}`,
          };
        }),
      });
    }
  }

  const usages = current.voucherDetails.filter((d) => !d.reversedAt);
  for (const usage of usages) {
    await tx.voucherDetail.update({
      where: { id: usage.id },
      data: { reversedAt: new Date() },
    });
    await tx.voucher.updateMany({
      where: { id: usage.voucherId, usedQuantity: { gt: 0 } },
      data: { usedQuantity: { decrement: 1 } },
    });
  }

  await tx.order.update({
    where: { id: current.id },
    data: { fulfillmentStatus: VendorOrderStatus.cancelled },
  });

  const reason = note || 'Điều phối viên chấp thuận hủy đơn & hoàn tiền';
  const shipmentsToReturn = (current.shipments || []).filter(
    (s) =>
      s.status !== ShipmentStatus.delivered &&
      s.status !== ShipmentStatus.returned,
  );
  await tx.shipment.updateMany({
    where: { orderId: current.id, status: { not: ShipmentStatus.delivered } },
    data: {
      status: ShipmentStatus.returned,
      failedReason: reason,
      notes: reason,
    },
  });
  if (shipmentsToReturn.length > 0 && tx.shipmentEvent?.createMany) {
    await tx.shipmentEvent.createMany({
      data: shipmentsToReturn.map((shipment) => ({
        shipmentId: shipment.id,
        status: ShipmentStatus.returned,
        actorRole: actorData.adminId ? 'admin' : 'employee',
        actorId: actorData.adminId ?? actorData.employeeId ?? null,
        description: reason,
      })),
    });
  }

  await tx.orderStatusHistory.create({
    data: {
      orderId: current.id,
      ...actorData,
      fromStatus: current.status,
      toStatus: OrderStatus.cancelled,
      note: `[CHẤP NHẬN HỦY & HOÀN TIỀN] ${note?.trim() || 'Nhân viên điều phối đã chấp thuận hủy đơn và hoàn trả tiền cho khách hàng'}`,
    },
  });
}

async function approvePostDeliveryRefundInTx(
  tx: Prisma.TransactionClient,
  current: OrderWithRelations,
  actorData: { adminId?: string; employeeId?: string },
  note?: string,
) {
  if (!current.payment || current.payment.status !== PaymentStatus.paid) {
    throw new ConflictException(
      'Đơn hàng này đã được hoàn tiền hoặc chưa ghi nhận thanh toán',
    );
  }
  const paidClaim = await tx.payment.updateMany({
    where: { orderId: current.id, status: PaymentStatus.paid },
    data: { status: PaymentStatus.refunded },
  });
  if (!paidClaim.count) {
    throw new ConflictException(
      'Yêu cầu hoàn tiền đã được xử lý bởi phiên làm việc khác',
    );
  }

  await tx.orderStatusHistory.create({
    data: {
      orderId: current.id,
      ...actorData,
      fromStatus: current.status,
      toStatus: current.status,
      note: `[CHẤP NHẬN HOÀN TIỀN] ${note?.trim() || 'Nhân viên điều phối đã chấp thuận hoàn tiền cho khách hàng'}`,
    },
  });
}

export async function decideOrderRefundRequest(
  deps: OrdersDeps,
  id: string,
  dto: { action: 'approve' | 'reject'; note?: string },
  user: UserInfo,
) {
  if (!dto?.action || !['approve', 'reject'].includes(dto.action)) {
    throw new BadRequestException('Hành động không hợp lệ');
  }

  if (user.role === 'employee') {
    const emp = await deps.prisma.extended.employee.findUnique({
      where: { id: user.userID },
      select: { id: true, department: true, permissions: true },
    });
    const isCoordinator =
      hasEmployeeOrderPerm(emp, 'confirm') ||
      hasEmployeeOrderPerm(emp, 'dispatch');
    if (!isCoordinator) {
      throw new ForbiddenException(
        'Chỉ nhân viên thuộc Bộ phận Điều phối & Liên kết Vendor mới có quyền duyệt yêu cầu hoàn tiền / hủy đơn',
      );
    }
  }

  const actorData: { adminId?: string; employeeId?: string } =
    user.role === 'admin'
      ? { adminId: user.userID }
      : { employeeId: user.userID };

  const updated = await deps.prisma.extendedTransaction(
    async (tx) => {
      const current = await tx.order.findUnique({
        where: { id },
        include: orderInclude,
      });
      if (!current) throw new NotFoundException('Đơn hàng không tồn tại');

      if (user.role === 'employee') {
        const handlingCoordinatorId = findHandlingCoordinatorId(current);
        const isAssignedToMe =
          current.assignedEmployeeId === user.userID ||
          handlingCoordinatorId === user.userID;
        if (!isAssignedToMe) {
          throw new ForbiddenException(
            'Bạn không có quyền xét duyệt yêu cầu hoàn tiền của đơn hàng do điều phối viên khác phụ trách',
          );
        }
      }

      const req = extractCancelRefundRequest(current.statusHistory);
      if (!req || req.status !== 'pending') {
        throw new BadRequestException(
          'Đơn hàng không có yêu cầu hủy / hoàn tiền nào đang chờ duyệt',
        );
      }

      if (dto.action === 'approve') {
        if (req.type === 'cancel_refund') {
          await approveCancelRefundInTx(tx, current, actorData, dto.note);
        } else if (
          req.type === 'refund' &&
          current.status === OrderStatus.completed
        ) {
          await approvePostDeliveryRefundInTx(tx, current, actorData, dto.note);
        } else {
          throw new BadRequestException(
            'Trạng thái đơn hàng hiện tại không hợp lệ để phê duyệt hoàn tiền',
          );
        }
      } else {
        await tx.orderStatusHistory.create({
          data: {
            orderId: id,
            ...actorData,
            fromStatus: current.status,
            toStatus: current.status,
            note: `[TỪ CHỐI YÊU CẦU HOÀN TIỀN] ${dto.note?.trim() || 'Yêu cầu chưa đáp ứng điều kiện hoàn tiền'}`,
          },
        });
      }

      return tx.order.findUniqueOrThrow({
        where: { id },
        include: orderInclude,
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  if (deps.notifications && updated.clientId) {
    const isApproved = dto.action === 'approve';
    await deps.notifications.notifyOrderUpdates([
      {
        clientId: updated.clientId,
        title: isApproved
          ? `Đã hoàn tiền đơn #${updated.orderCode}`
          : `Từ chối yêu cầu hoàn tiền đơn #${updated.orderCode}`,
        content: isApproved
          ? `Yêu cầu hoàn tiền cho đơn hàng #${updated.orderCode} đã được phê duyệt.`
          : `Yêu cầu hoàn tiền đơn #${updated.orderCode} bị từ chối${dto.note?.trim() ? `: "${dto.note.trim()}"` : '.'}`,
        data: {
          orderId: updated.id,
          orderCode: updated.orderCode,
          status: updated.status,
          event: isApproved ? 'refund_approved' : 'refund_rejected',
        },
      },
    ]);
  }

  emitOrderRealtime(deps.realtime, updated, 'order:updated');
  return updated;
}
