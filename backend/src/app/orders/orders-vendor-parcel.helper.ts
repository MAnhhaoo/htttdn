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
  vendorOrder: {
    id: string;
    vendorOrderCode: string;
    shipment: { id: string; carrierId: string | null } | null;
  },
  newStatus: VendorOrderStatus,
  assignedShipperId: string | null,
): OrderNotificationInput[] {
  const statusLabel = VENDOR_ORDER_STATUS_LABELS[newStatus] || newStatus;
  const notifs: OrderNotificationInput[] = [];
  const courierId =
    assignedShipperId || vendorOrder.shipment?.carrierId || null;

  if (courierId) {
    const isReady = newStatus === VendorOrderStatus.ready_for_pickup;
    notifs.push({
      employeeId: courierId,
      title: isReady
        ? `Kiện hàng #${vendorOrder.vendorOrderCode} sẵn sàng lấy hàng`
        : `Shop cập nhật kiện #${vendorOrder.vendorOrderCode}`,
      content: isReady
        ? `Shop đã đóng gói xong kiện ${vendorOrder.vendorOrderCode} (đơn #${parentOrder.orderCode}). Vui lòng đến kho lấy hàng.`
        : `Kiện hàng ${vendorOrder.vendorOrderCode} (đơn #${parentOrder.orderCode}) chuyển sang trạng thái: ${statusLabel}.`,
      data: {
        orderId: parentOrder.id,
        orderCode: parentOrder.orderCode,
        vendorOrderId: vendorOrder.id,
        shipmentId: vendorOrder.shipment?.id,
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
      content: `Kiện hàng ${vendorOrder.vendorOrderCode} đã chuyển sang trạng thái: ${statusLabel}.`,
      data: {
        orderId: parentOrder.id,
        orderCode: parentOrder.orderCode,
        vendorOrderId: vendorOrder.id,
        status: newStatus,
        event: 'vendor_order_updated',
      },
    });
  }

  if (parentOrder.clientId) {
    notifs.push({
      clientId: parentOrder.clientId,
      title: `Cập nhật đơn hàng #${parentOrder.orderCode}`,
      content: `Shop đã cập nhật kiện hàng thuộc đơn #${parentOrder.orderCode} sang trạng thái: ${statusLabel}.`,
      data: {
        orderId: parentOrder.id,
        orderCode: parentOrder.orderCode,
        vendorOrderId: vendorOrder.id,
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
  const vendorOrder = await deps.prisma.extended.vendorOrder.findFirst({
    where: {
      OR: [
        ...(isUUID ? [{ id }, { orderId: id }] : []),
        { vendorOrderCode: id },
      ],
      vendorId: user.userID,
    },
    include: {
      details: true,
      order: { include: { vendorOrders: true } },
      shipment: true,
    },
  });

  if (!vendorOrder) {
    throw new NotFoundException('Không tìm thấy kiện hàng của shop');
  }

  const currentStatus = vendorOrder.status;
  const newStatus = dto.status;

  if (currentStatus === newStatus) {
    const {
      order: _order,
      details: _details,
      shipment: _shipment,
      ...unchanged
    } = vendorOrder;
    return {
      success: true,
      message: 'Trạng thái kiện hàng không thay đổi',
      vendorOrder: unchanged,
    };
  }
  if (
    vendorOrder.order.status === OrderStatus.cancelled ||
    vendorOrder.order.status === OrderStatus.completed
  ) {
    throw new BadRequestException(
      'Đơn hàng đã kết thúc, không thể cập nhật kiện hàng',
    );
  }
  if (
    newStatus !== VendorOrderStatus.cancelled &&
    vendorOrder.order.status === OrderStatus.pending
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
    const order = await deps.prisma.extended.order.findUniqueOrThrow({
      where: { id: vendorOrder.orderId },
      include: orderInclude,
    });
    if (order.vendorOrders.length !== 1) {
      throw new BadRequestException(
        'Đơn nhiều shop cũ cần Admin xử lý hủy toàn đơn',
      );
    }
    const cancelled = (await cancelOrderFn(
      deps,
      order.id,
      { status: OrderStatus.cancelled, note: dto.note },
      user,
    )) as OrderWithRelations;
    return {
      success: true,
      message: 'Đã hủy kiện và đồng bộ đơn, thanh toán, voucher, tồn kho',
      vendorOrder: cancelled.vendorOrders.find(
        (parcel) => parcel.id === vendorOrder.id,
      ),
    };
  }

  const confirmedLegacyParcel =
    currentStatus === VendorOrderStatus.pending &&
    newStatus === VendorOrderStatus.processing &&
    vendorOrder.order.status !== OrderStatus.pending;
  if (
    !confirmedLegacyParcel &&
    !VENDOR_ORDER_TRANSITIONS[currentStatus]?.includes(newStatus)
  ) {
    throw new BadRequestException(
      `Không thể chuyển kiện hàng từ trạng thái "${currentStatus}" sang "${newStatus}"`,
    );
  }

  const updated = await deps.prisma.extendedTransaction(async (tx) => {
    const vo = await tx.vendorOrder.update({
      where: { id: vendorOrder.id },
      data: {
        status: newStatus,
        notes: dto.note
          ? vendorOrder.notes
            ? `${vendorOrder.notes} | ${dto.note}`
            : dto.note
          : vendorOrder.notes,
        updatedAt: new Date(),
      },
    });

    let mappedOrderStatus: OrderStatus = vendorOrder.order.status;
    const otherVendorOrders = (vendorOrder.order.vendorOrders || []).filter(
      (o) => o.id !== vendorOrder.id,
    );

    if (newStatus === VendorOrderStatus.shipping) {
      const allShipping = otherVendorOrders.every(
        (o) =>
          o.status === VendorOrderStatus.shipping ||
          o.status === VendorOrderStatus.delivered ||
          o.status === VendorOrderStatus.cancelled,
      );
      if (allShipping && vendorOrder.order.status !== OrderStatus.shipping) {
        mappedOrderStatus = OrderStatus.shipping;
        await tx.order.update({
          where: { id: vendorOrder.orderId },
          data: { status: OrderStatus.shipping },
        });
      }
    } else if (
      (newStatus === VendorOrderStatus.processing ||
        newStatus === VendorOrderStatus.ready_for_pickup) &&
      vendorOrder.order.status === OrderStatus.confirmed
    ) {
      mappedOrderStatus = OrderStatus.processing;
      await tx.order.update({
        where: { id: vendorOrder.orderId },
        data: { status: OrderStatus.processing },
      });
    }

    let assignedShipper: {
      id: string;
      fullName: string;
      employeeCode: string;
      department: string;
    } | null = null;
    if (
      (newStatus === VendorOrderStatus.ready_for_pickup ||
        newStatus === VendorOrderStatus.shipping) &&
      vendorOrder.shipment
    ) {
      if (!vendorOrder.shipment.carrierId) {
        assignedShipper = await findBestShipperEmployee(deps.prisma, tx);
      } else {
        assignedShipper = await tx.employee.findUnique({
          where: { id: vendorOrder.shipment.carrierId },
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
        vendorOrder.shipment.carrierId ||
        (assignedShipper ? assignedShipper.id : null);

      await tx.shipment.update({
        where: { id: vendorOrder.shipment.id },
        data: {
          status: nextShipStatus,
          carrierId: effectiveCarrierId,
          carrierType: 'employee',
          notes: assignedShipper
            ? `Bưu tá tiếp nhận: ${assignedShipper.fullName} (${assignedShipper.employeeCode}) - Phòng Vận chuyển & Giao nhận`
            : vendorOrder.shipment.notes,
          updatedAt: new Date(),
        },
      });

      await tx.shipmentEvent.create({
        data: {
          shipmentId: vendorOrder.shipment.id,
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
            orderId: vendorOrder.orderId,
            employeeId: assignedShipper.id,
            fromStatus: vendorOrder.order.status,
            toStatus: mappedOrderStatus,
            note: `[Phân công giao nhận] Shop đóng gói hoàn tất, chuyển kiện hàng ${vendorOrder.vendorOrderCode} cho bưu tá [${assignedShipper.fullName} / ${assignedShipper.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận`,
          },
        });
      }
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId: vendorOrder.orderId,
        vendorId: user.userID,
        fromStatus: vendorOrder.order.status,
        toStatus: mappedOrderStatus,
        note: `[Kiện ${vendorOrder.vendorOrderCode}] ${dto.note || `Shop cập nhật trạng thái: ${newStatus}`}`,
      },
    });
    return { vo, assignedShipper };
  });

  const parentOrder = await deps.prisma.extended.order.findUnique({
    where: { id: vendorOrder.orderId },
    include: orderInclude,
  });
  if (parentOrder)
    emitOrderRealtime(deps.realtime, parentOrder, 'order:updated');

  if (deps.notifications && parentOrder) {
    await deps.notifications.notifyOrderUpdates(
      buildVendorOrderNotifications(
        parentOrder,
        vendorOrder,
        newStatus,
        updated.assignedShipper?.id ?? null,
      ),
    );
  }

  if (updated.assignedShipper && vendorOrder.shipment) {
    const shipPayload = {
      shipmentId: vendorOrder.shipment.id,
      orderId: vendorOrder.orderId,
      trackingNumber: vendorOrder.shipment.trackingNumber,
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
