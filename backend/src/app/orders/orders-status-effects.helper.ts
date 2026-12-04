import { BadRequestException, ForbiddenException } from '@nestjs/common';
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
  ORDER_STATUS_LABELS,
  type OrderNotificationInput,
} from 'src/app/notifications/notifications.service';
import type { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { DEPARTMENT_KEYWORDS, isShippingDept } from './order-assignment.helper';
import {
  createShipmentWithInitialEvent,
  getYearMonth,
  hasEmployeeOrderPerm,
  type OrderWithRelations,
} from './orders.types';

export type CachedEmployee = {
  id: string;
  fullName: string;
  employeeCode: string;
  department: string | null;
  permissions: Prisma.JsonValue | null;
  assignedOrderScope: string;
};

export function assertUpdateStatusAuthorization(
  current: OrderWithRelations,
  dto: UpdateOrderStatusDto,
  user: UserInfo,
  cachedEmp: CachedEmployee | null,
  options?: { allowCourierReturn?: boolean },
): 'prepaid_cancel_request' | 'ok' {
  if (user.role === 'employee') {
    const isCourier = cachedEmp && isShippingDept(cachedEmp.department);
    const isExceptionStaff = Boolean(
      cachedEmp?.department?.includes(DEPARTMENT_KEYWORDS.EXCEPTION),
    );
    const isHistoricalExceptionAssignee =
      isExceptionStaff &&
      (current.statusHistory || []).some(
        (h) =>
          h.employeeId === user.userID &&
          typeof h.note === 'string' &&
          (h.note.startsWith('[Chuyển Ban Xử lý Sự cố]') ||
            h.note.startsWith('[Sự cố vận đơn]') ||
            h.note.startsWith('[Chỉ định Xử lý Sự cố]')),
      );
    const isAssigned = isCourier
      ? (current.shipments || []).some((s) => s.carrierId === user.userID)
      : current.assignedEmployeeId === user.userID ||
        isHistoricalExceptionAssignee;
    if (!isAssigned) {
      throw new ForbiddenException(
        'Bạn không có quyền thao tác trên đơn hàng được phân công cho nhân viên khác',
      );
    }

    if (dto.status === OrderStatus.confirmed) {
      if (
        !hasEmployeeOrderPerm(cachedEmp, 'confirm') &&
        !hasEmployeeOrderPerm(cachedEmp, 'dispatch') &&
        !hasEmployeeOrderPerm(cachedEmp, 'exception')
      ) {
        throw new ForbiddenException(
          'Chỉ nhân viên thuộc Bộ phận Điều phối & Liên kết Vendor mới có quyền xác nhận và chuyển đơn cho Vendor',
        );
      }
    } else if (dto.status === OrderStatus.processing) {
      if (
        !hasEmployeeOrderPerm(cachedEmp, 'dispatch') &&
        !hasEmployeeOrderPerm(cachedEmp, 'confirm') &&
        !hasEmployeeOrderPerm(cachedEmp, 'exception')
      ) {
        throw new ForbiddenException(
          'Chỉ nhân viên Điều phối hoặc Ban Xử lý Sự cố mới có quyền chuyển đơn sang bước đóng gói',
        );
      }
    } else if (
      dto.status === OrderStatus.shipping ||
      dto.status === OrderStatus.completed
    ) {
      if (
        !hasEmployeeOrderPerm(cachedEmp, 'shipping') &&
        !hasEmployeeOrderPerm(cachedEmp, 'exception')
      ) {
        throw new ForbiddenException(
          'Chỉ Bưu tá phụ trách hoặc Ban Xử lý Sự cố mới có quyền cập nhật trạng thái giao hàng',
        );
      }
    } else if (dto.status === OrderStatus.cancelled) {
      if (
        !options?.allowCourierReturn &&
        !hasEmployeeOrderPerm(cachedEmp, 'reject')
      ) {
        throw new ForbiddenException(
          'Chỉ nhân viên thuộc Bộ phận Xử lý Sự cố & Ngoại lệ Đơn mới có quyền xử lý ngoại lệ hoặc hủy đơn hàng',
        );
      }
    }
    return 'ok';
  }

  if (user.role === 'vendor') {
    const orderVendorIds = new Set(
      [
        current.vendorId,
        ...(current.details || []).map(
          (d) => d.productVariant?.productColor?.product?.vendorId,
        ),
      ].filter((vId): vId is string => Boolean(vId)),
    );
    if (
      dto.status !== OrderStatus.cancelled ||
      current.status === OrderStatus.shipping ||
      orderVendorIds.size !== 1 ||
      !orderVendorIds.has(user.userID)
    ) {
      throw new ForbiddenException(
        'Vendor chỉ được hủy đơn của shop khi chưa bàn giao vận chuyển',
      );
    }
    return 'ok';
  }

  if (user.role === 'client') {
    if (dto.status !== OrderStatus.cancelled) {
      throw new ForbiddenException(
        'Khách hàng chỉ được phép hủy đơn hàng chưa vận chuyển',
      );
    }
    if (current.status === OrderStatus.shipping) {
      throw new BadRequestException(
        'Đơn hàng đang vận chuyển, vui lòng thao tác lại sau khi nhận hàng',
      );
    }
    if (current.status === OrderStatus.completed) {
      throw new BadRequestException(
        'Đơn hàng đã giao thành công, vui lòng gửi yêu cầu hoàn tiền',
      );
    }
    if (
      current.status !== OrderStatus.pending &&
      current.status !== OrderStatus.confirmed &&
      current.status !== OrderStatus.processing
    ) {
      throw new ForbiddenException(
        'Không thể hủy đơn hàng ở trạng thái hiện tại',
      );
    }
    if (current.payment?.status === PaymentStatus.paid) {
      return 'prepaid_cancel_request';
    }
  }
  return 'ok';
}

export async function applyCancelledOrderSideEffects(
  tx: Prisma.TransactionClient,
  current: OrderWithRelations,
  dto: UpdateOrderStatusDto,
  user: UserInfo,
) {
  const detailsToRestock =
    current.fulfillmentStatus === VendorOrderStatus.cancelled
      ? []
      : current.details;
  const usages = current.voucherDetails.filter((d) => !d.reversedAt);
  const shipmentsToReturn = current.shipments.filter(
    (s) =>
      s.status !== ShipmentStatus.returned &&
      s.status !== ShipmentStatus.delivered,
  );
  const reversedAt = new Date();

  const restockedVariants = await Promise.all(
    detailsToRestock.map((detail) =>
      tx.productVariant.update({
        where: { id: detail.productVariantId },
        data: { stock: { increment: detail.quantity } },
      }),
    ),
  );

  await Promise.all([
    ...(restockedVariants.length > 0 && tx.stockMovement?.createMany
      ? [
          tx.stockMovement.createMany({
            data: detailsToRestock.map((detail, idx) => {
              const afterStock =
                restockedVariants[idx]?.stock ?? detail.quantity;
              return {
                productVariantId: detail.productVariantId,
                type: StockMovementType.return_restock,
                quantityChange: detail.quantity,
                previousStock: Math.max(0, afterStock - detail.quantity),
                newStock: afterStock,
                referenceOrderId: current.id,
                actorRole: user.role,
                actorId: user.userID,
                note: `Hoàn tồn kho do hủy đơn #${current.orderCode}`,
              };
            }),
          }),
        ]
      : []),
    ...(usages.length > 0
      ? [
          tx.voucherDetail.updateMany({
            where: { id: { in: usages.map((u) => u.id) } },
            data: { reversedAt },
          }),
          tx.voucher.updateMany({
            where: {
              id: { in: usages.map((u) => u.voucherId) },
              usedQuantity: { gt: 0 },
            },
            data: { usedQuantity: { decrement: 1 } },
          }),
        ]
      : []),
    tx.payment.update({
      where: { orderId: current.id },
      data: {
        status:
          current.payment?.status === PaymentStatus.paid
            ? PaymentStatus.refunded
            : PaymentStatus.cancelled,
      },
    }),
    tx.shipment.updateMany({
      where: { orderId: current.id, status: { not: ShipmentStatus.delivered } },
      data: {
        status: ShipmentStatus.returned,
        failedReason: dto.note || 'Đơn hàng bị hủy, hoàn hàng về kho',
        notes: dto.note
          ? `Hủy đơn: ${dto.note}`
          : 'Đơn hàng bị hủy, hoàn hàng về kho',
      },
    }),
    ...(shipmentsToReturn.length > 0
      ? [
          tx.shipmentEvent.createMany({
            data: shipmentsToReturn.map((shipment) => ({
              shipmentId: shipment.id,
              status: ShipmentStatus.returned,
              actorRole: user.role,
              actorId: user.userID,
              description: dto.note || 'Đơn hàng bị hủy, hoàn hàng về kho',
            })),
          }),
        ]
      : []),
  ]);
}

export async function ensureOrderShipmentInTx(
  tx: Prisma.TransactionClient,
  current: OrderWithRelations,
  user: UserInfo,
) {
  if (current.shipments.length > 0) return;
  await createShipmentWithInitialEvent(tx, {
    yearMonth: getYearMonth(),
    orderId: current.id,
    carrierId: null,
    status: ShipmentStatus.pending,
    shippingAddress: current.shippingAddress,
    receiverName: current.receiverName,
    receiverPhone: current.receiverPhone,
    notes:
      'Kiện hàng đã được điều phối chuyển cho Vendor. Chờ Shop đóng gói hoàn tất để điều phối bưu tá vận chuyển.',
    eventLocation: 'Trung tâm phân phối MIVA Hub',
    eventDescription:
      'Đơn hàng được xác nhận và khởi tạo vận đơn. Chờ đối tác Vendor đóng gói hoàn tất để điều phối bưu tá.',
    actorRole: user.role,
    actorId: user.userID,
  });
}

export async function createEmployeeIncidentNotificationsInTx(
  tx: Prisma.TransactionClient,
  current: OrderWithRelations,
  dto: UpdateOrderStatusDto,
  user: UserInfo,
  cachedEmp: CachedEmployee | null,
) {
  const empName = cachedEmp
    ? `${cachedEmp.fullName} (${cachedEmp.employeeCode || 'NV'})`
    : 'Nhân viên điều phối';
  const orderCodeStr =
    current.orderCode || current.id.slice(0, 8).toUpperCase();
  const rawNote = dto.note || '';
  const noteLower = rawNote.toLowerCase();

  const shouldNotifyAdmin =
    dto.notifyTarget === 'admin' ||
    dto.notifyTarget === 'both' ||
    (!dto.notifyTarget &&
      (noteLower.includes('admin') ||
        noteLower.includes('chuyển tiếp') ||
        noteLower.includes('phê duyệt') ||
        noteLower.includes('báo cáo sự cố')));

  const shouldNotifyVendor =
    dto.notifyTarget === 'vendor' ||
    dto.notifyTarget === 'both' ||
    (!dto.notifyTarget &&
      (noteLower.includes('vendor') ||
        noteLower.includes('kho') ||
        noteLower.includes('đốc thúc') ||
        noteLower.includes('xử lý sự cố') ||
        noteLower.includes('sla')));

  if (shouldNotifyAdmin) {
    const admins = await tx.admin.findMany({
      where: { status: 'active', deletedAt: null },
      select: { id: true },
    });
    if (admins.length > 0) {
      await tx.notification.createMany({
        data: admins.map((adm) => ({
          adminId: adm.id,
          type: 'order_update',
          title: dto.title || `[Báo cáo sự cố] Đơn hàng #${orderCodeStr}`,
          content: `Nhân viên ${empName} đã lập báo cáo sự cố / chuyển tiếp: ${rawNote}`,
          data: {
            orderId: current.id,
            orderCode: orderCodeStr,
            employeeId: user.userID,
            employeeName: empName,
            type: 'employee_incident_report',
          },
        })),
      });
    }
  }

  if (shouldNotifyVendor) {
    const vendorIds = Array.from(
      new Set(
        current.details
          .map((d) => d.productVariant?.productColor?.product?.vendorId)
          .filter((vId): vId is string => Boolean(vId)),
      ),
    );
    if (vendorIds.length > 0) {
      await tx.notification.createMany({
        data: vendorIds.map((vId) => ({
          vendorId: vId,
          type: 'order_update',
          title: dto.title || `[Thông báo sự cố đơn hàng] #${orderCodeStr}`,
          content: `Nhân viên điều phối ${empName} gửi thông báo xử lý đơn hàng: ${rawNote}`,
          data: {
            orderId: current.id,
            orderCode: orderCodeStr,
            employeeId: user.userID,
            employeeName: empName,
            type: 'employee_incident_action',
          },
        })),
      });
    }
  }
}

export function buildOrderStatusNotifications(
  updated: OrderWithRelations,
  dto: UpdateOrderStatusDto,
  user: UserInfo,
  assignedExceptionEmp: { id: string } | null,
): OrderNotificationInput[] {
  const orderCodeStr = updated.orderCode;
  const statusLabel = ORDER_STATUS_LABELS[dto.status] || dto.status;
  const noteText = dto.note?.trim() ? ` (${dto.note.trim()})` : '';
  const notifs: OrderNotificationInput[] = [];

  if (
    updated.clientId &&
    !(user.role === 'client' && user.userID === updated.clientId)
  ) {
    notifs.push({
      clientId: updated.clientId,
      title: `Đơn hàng #${orderCodeStr}: ${statusLabel}`,
      content: `Đơn hàng #${orderCodeStr} đã chuyển sang trạng thái "${statusLabel}"${noteText}.`,
      data: {
        orderId: updated.id,
        orderCode: orderCodeStr,
        status: dto.status,
        event: 'order_status_updated',
      },
    });
  }

  const vendorIds = new Set<string>();
  if (updated.vendorId) {
    vendorIds.add(updated.vendorId);
  }
  for (const d of updated.details || []) {
    const vId = d.productVariant?.productColor?.product?.vendorId;
    if (vId) vendorIds.add(vId);
  }
  for (const vendorId of vendorIds) {
    if (user.role === 'vendor' && user.userID === vendorId) continue;
    notifs.push({
      vendorId,
      title: `Đơn hàng #${orderCodeStr}: ${statusLabel}`,
      content: `Đơn hàng #${orderCodeStr} đã chuyển sang trạng thái "${statusLabel}"${noteText}.`,
      data: {
        orderId: updated.id,
        orderCode: orderCodeStr,
        status: dto.status,
        event: 'order_status_updated',
      },
    });
  }

  const notifiedEmployees = new Set<string>();
  if (
    updated.assignedEmployeeId &&
    !(user.role === 'employee' && user.userID === updated.assignedEmployeeId)
  ) {
    notifiedEmployees.add(updated.assignedEmployeeId);
    notifs.push({
      employeeId: updated.assignedEmployeeId,
      title: `Đơn hàng #${orderCodeStr}: ${statusLabel}`,
      content: `Đơn hàng #${orderCodeStr} bạn phụ trách đã chuyển sang trạng thái "${statusLabel}"${noteText}.`,
      data: {
        orderId: updated.id,
        orderCode: orderCodeStr,
        status: dto.status,
        event: 'order_status_updated',
      },
    });
  }

  for (const s of updated.shipments || []) {
    if (
      s.carrierId &&
      !notifiedEmployees.has(s.carrierId) &&
      !(user.role === 'employee' && user.userID === s.carrierId)
    ) {
      notifiedEmployees.add(s.carrierId);
      notifs.push({
        employeeId: s.carrierId,
        title: `Vận đơn #${s.trackingNumber || orderCodeStr}: ${statusLabel}`,
        content: `Đơn hàng #${orderCodeStr} bạn phụ trách giao đã chuyển sang trạng thái "${statusLabel}"${noteText}.`,
        data: {
          orderId: updated.id,
          orderCode: orderCodeStr,
          shipmentId: s.id,
          status: dto.status,
          event: 'order_status_updated',
        },
      });
    }
  }

  if (assignedExceptionEmp && !notifiedEmployees.has(assignedExceptionEmp.id)) {
    notifs.push({
      employeeId: assignedExceptionEmp.id,
      title: `Phân công xử lý sự cố đơn #${orderCodeStr}`,
      content: `Hồ sơ sự cố đơn hàng #${orderCodeStr} vừa được chuyển giao cho bạn tiếp nhận và giải quyết${noteText}.`,
      data: {
        orderId: updated.id,
        orderCode: orderCodeStr,
        status: dto.status,
        event: 'order_exception',
      },
    });
  }
  return notifs;
}
