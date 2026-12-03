import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OrderStatus, ShipmentStatus, VendorOrderStatus } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import {
  type OrderNotificationInput,
  VENDOR_ORDER_STATUS_LABELS,
} from 'src/app/notifications/notifications.service';
import {
  UpdateOrderStatusDto,
  UpdateVendorOrderStatusDto,
} from './dto/update-order-status.dto';
import { findBestShipperEmployee } from './orders-assignment-ops.helper';
import {
  emitOrderRealtime,
  orderInclude,
  VENDOR_ORDER_TRANSITIONS,
  type OrdersDeps,
  type OrderWithRelations,
} from './orders.types';

function buildVendorOrderNotifications(
  parentOrder: OrderWithRelations,
  primaryShipment: { id: string; carrierId: string | null } | null,
  newStatus: VendorOrderStatus,
  assignedShipperId: string | null,
): OrderNotificationInput[] {
  const statusLabel = VENDOR_ORDER_STATUS_LABELS[newStatus] || newStatus;
  const notifs: OrderNotificationInput[] = [];
  const courierId = assignedShipperId || primaryShipment?.carrierId || null;

  if (courierId) {
    const isReady = newStatus === VendorOrderStatus.ready_for_pickup;
    notifs.push({
      employeeId: courierId,
      title: isReady
        ? `Đơn hàng #${parentOrder.orderCode} sẵn sàng lấy hàng`
        : `Shop cập nhật đơn #${parentOrder.orderCode}`,
      content: isReady
        ? `Shop đã đóng gói xong đơn #${parentOrder.orderCode}. Vui lòng đến kho lấy hàng.`
        : `Đơn hàng #${parentOrder.orderCode} chuyển sang trạng thái đóng gói: ${statusLabel}.`,
      data: {
        orderId: parentOrder.id,
        orderCode: parentOrder.orderCode,
        shipmentId: primaryShipment?.id,
        status: newStatus,
        event: 'vendor_order_updated',
      },
    });
  }

  if (
    parentOrder.assignedEmployeeId &&
    parentOrder.assignedEmployeeId !== courierId
  ) {
    notifs.push({
      employeeId: parentOrder.assignedEmployeeId,
      title: `Shop cập nhật đơn #${parentOrder.orderCode}`,
      content: `Đơn hàng #${parentOrder.orderCode} đã chuyển sang trạng thái đóng gói: ${statusLabel}.`,
      data: {
        orderId: parentOrder.id,
        orderCode: parentOrder.orderCode,
        status: newStatus,
        event: 'vendor_order_updated',
      },
    });
  }

  if (parentOrder.clientId) {
    notifs.push({
      clientId: parentOrder.clientId,
      title: `Cập nhật đơn hàng #${parentOrder.orderCode}`,
      content: `Shop đã cập nhật đơn hàng #${parentOrder.orderCode} sang trạng thái: ${statusLabel}.`,
      data: {
        orderId: parentOrder.id,
        orderCode: parentOrder.orderCode,
        status: newStatus,
        event: 'vendor_order_updated',
      },
    });
  }
  return notifs;
}

export async function executeUpdateVendorOrderStatus(
  deps: OrdersDeps,
  id: string,
  dto: UpdateVendorOrderStatusDto,
  user: UserInfo,
  cancelOrderFn: (
    deps: OrdersDeps,
    orderId: string,
    dto: UpdateOrderStatusDto,
    user: UserInfo,
  ) => Promise<unknown>,
) {
  const isUUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const targetOrder = await deps.prisma.extended.order.findFirst({
    where: {
      OR: [...(isUUID ? [{ id }] : []), { orderCode: id }],
      vendorId: user.userID,
    },
    include: {
      details: true,
      shipments: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!targetOrder) {
    throw new NotFoundException('Không tìm thấy kiện hàng của shop');
  }

  const currentStatus = targetOrder.fulfillmentStatus;
  const newStatus = dto.status;

  if (currentStatus === newStatus) {
    return {
      success: true,
      message: 'Trạng thái kiện hàng không thay đổi',
      vendorOrder: {
        id: targetOrder.id,
        orderId: targetOrder.id,
        orderCode: targetOrder.orderCode,
        status: targetOrder.fulfillmentStatus,
        fulfillmentStatus: targetOrder.fulfillmentStatus,
      },
    };
  }
  if (
    targetOrder.status === OrderStatus.cancelled ||
    targetOrder.status === OrderStatus.completed
  ) {
    throw new BadRequestException(
      'Đơn hàng đã kết thúc, không thể cập nhật kiện hàng',
    );
  }
  if (
    newStatus !== VendorOrderStatus.cancelled &&
    targetOrder.status === OrderStatus.pending
  ) {
    throw new BadRequestException(
      'Chờ Admin hoặc nhân viên MIVA xác nhận đơn hàng trước khi đóng gói',
    );
  }
  if (newStatus === VendorOrderStatus.delivered) {
    throw new BadRequestException(
      'Bưu tá hoặc Admin xác nhận giao thành công qua vận đơn',
    );
  }
  if (newStatus === VendorOrderStatus.cancelled) {
    const cancelled = await cancelOrderFn(
      deps,
      targetOrder.id,
      { status: OrderStatus.cancelled, note: dto.note },
      user,
    );
    return {
      success: true,
      message: 'Đã hủy kiện và đồng bộ đơn, thanh toán, voucher, tồn kho',
      vendorOrder: cancelled,
    };
  }

  const confirmedLegacyParcel =
    currentStatus === VendorOrderStatus.pending &&
    newStatus === VendorOrderStatus.processing &&
    targetOrder.status !== OrderStatus.pending;
  if (
    !confirmedLegacyParcel &&
    !VENDOR_ORDER_TRANSITIONS[currentStatus]?.includes(newStatus)
  ) {
    throw new BadRequestException(
      `Không thể chuyển kiện hàng từ trạng thái "${currentStatus}" sang "${newStatus}"`,
    );
  }

  const primaryShipment = targetOrder.shipments?.[0] ?? null;

  const updated = await deps.prisma.extendedTransaction(async (tx) => {
    let mappedOrderStatus: OrderStatus = targetOrder.status;
    if (
      newStatus === VendorOrderStatus.shipping &&
      targetOrder.status !== OrderStatus.shipping
    ) {
      mappedOrderStatus = OrderStatus.shipping;
    } else if (
      (newStatus === VendorOrderStatus.processing ||
        newStatus === VendorOrderStatus.ready_for_pickup) &&
      targetOrder.status === OrderStatus.confirmed
    ) {
      mappedOrderStatus = OrderStatus.processing;
    }

    const vo = await tx.order.update({
      where: { id: targetOrder.id },
      data: {
        fulfillmentStatus: newStatus,
        status: mappedOrderStatus,
        vendorNotes: dto.note
          ? targetOrder.vendorNotes
            ? `${targetOrder.vendorNotes} | ${dto.note}`
            : dto.note
          : targetOrder.vendorNotes,
        updatedAt: new Date(),
      },
    });

    let assignedShipper: {
      id: string;
      fullName: string;
      employeeCode: string;
      department: string;
    } | null = null;
    if (
      (newStatus === VendorOrderStatus.ready_for_pickup ||
        newStatus === VendorOrderStatus.shipping) &&
      primaryShipment
    ) {
      if (!primaryShipment.carrierId) {
        assignedShipper = await findBestShipperEmployee(deps.prisma, tx);
      } else {
        assignedShipper = await tx.employee.findUnique({
          where: { id: primaryShipment.carrierId },
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            department: true,
          },
        });
      }

      const nextShipStatus =
        newStatus === VendorOrderStatus.ready_for_pickup
          ? ShipmentStatus.picking_up
          : ShipmentStatus.in_transit;
      const effectiveCarrierId =
        primaryShipment.carrierId ||
        (assignedShipper ? assignedShipper.id : null);

      await tx.shipment.update({
        where: { id: primaryShipment.id },
        data: {
          status: nextShipStatus,
          carrierId: effectiveCarrierId,
          carrierType: 'employee',
          notes: assignedShipper
            ? `Bưu tá tiếp nhận: ${assignedShipper.fullName} (${assignedShipper.employeeCode}) - Phòng Vận chuyển & Giao nhận`
            : primaryShipment.notes,
          updatedAt: new Date(),
        },
      });

      await tx.shipmentEvent.create({
        data: {
          shipmentId: primaryShipment.id,
          status: nextShipStatus,
          location: 'Kho hàng đối tác Vendor',
          description:
            dto.note ||
            (newStatus === VendorOrderStatus.ready_for_pickup
              ? assignedShipper
                ? `Shop đã đóng gói hoàn tất. Chuyển giao kiện hàng cho bưu tá [${assignedShipper.fullName} / ${assignedShipper.employeeCode}] (Phòng Vận chuyển & Giao nhận) để tiếp nhận và đi giao.`
                : 'Shop đã đóng gói hoàn tất. Kiện hàng sẵn sàng bàn giao cho bưu tá MIVA.'
              : 'Kiện hàng đã xuất kho và đang trong quá trình vận chuyển.'),
          actorRole: 'vendor',
          actorId: user.userID,
        },
      });

      if (assignedShipper) {
        await tx.orderStatusHistory.create({
          data: {
            orderId: targetOrder.id,
            employeeId: assignedShipper.id,
            fromStatus: targetOrder.status,
            toStatus: mappedOrderStatus,
            note: `[Phân công giao nhận] Shop đóng gói hoàn tất, chuyển đơn hàng #${targetOrder.orderCode} cho bưu tá [${assignedShipper.fullName} / ${assignedShipper.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận`,
          },
        });
      }
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId: targetOrder.id,
        vendorId: user.userID,
        fromStatus: targetOrder.status,
        toStatus: mappedOrderStatus,
        note: `[Shop đóng gói #${targetOrder.orderCode}] ${dto.note || `Shop cập nhật trạng thái: ${newStatus}`}`,
      },
    });
    return { vo, assignedShipper };
  });

  const parentOrder = await deps.prisma.extended.order.findUnique({
    where: { id: targetOrder.id },
    include: orderInclude,
  });
  if (parentOrder)
    emitOrderRealtime(deps.realtime, parentOrder, 'order:updated');

  if (deps.notifications && parentOrder) {
    await deps.notifications.notifyOrderUpdates(
      buildVendorOrderNotifications(
        parentOrder,
        primaryShipment,
        newStatus,
        updated.assignedShipper?.id ?? null,
      ),
    );
  }

  if (updated.assignedShipper && primaryShipment) {
    const shipPayload = {
      shipmentId: primaryShipment.id,
      orderId: targetOrder.id,
      trackingNumber: primaryShipment.trackingNumber,
      status:
        newStatus === VendorOrderStatus.ready_for_pickup
          ? ShipmentStatus.picking_up
          : ShipmentStatus.in_transit,
    };
    deps.realtime.emitToUser(
      updated.assignedShipper.id,
      'shipment:assigned',
      shipPayload,
    );
    deps.realtime.emitToEmployees('shipment:updated', shipPayload);
  }

  return {
    success: true,
    message: `Cập nhật trạng thái kiện hàng thành công (${newStatus})`,
    vendorOrder: updated.vo,
  };
}
