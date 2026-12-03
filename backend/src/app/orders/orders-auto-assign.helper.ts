import { OrderStatus, ShipmentStatus } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import {
  loadShipperPoolWithLoads,
  pickNextShipperFromPool,
} from './order-assignment.helper';
import {
  createShipmentWithInitialEvent,
  type OrdersDeps,
} from './orders.types';

export async function autoAssignAllOrders(deps: OrdersDeps, user: UserInfo) {
  const [unassignedShipments, ordersWithoutShipment, shipperPool] =
    await Promise.all([
      deps.prisma.extended.shipment.findMany({
        where: {
          carrierId: null,
          order: {
            status: { notIn: [OrderStatus.completed, OrderStatus.cancelled] },
          },
        },
        select: {
          id: true,
          orderId: true,
          trackingNumber: true,
          order: { select: { status: true } },
        },
        take: 200,
      }),
      deps.prisma.extended.order.findMany({
        where: {
          shipments: { none: {} },
          status: { notIn: [OrderStatus.completed, OrderStatus.cancelled] },
        },
        select: {
          id: true,
          status: true,
          shippingAddress: true,
          receiverName: true,
          receiverPhone: true,
        },
        take: 200,
      }),
      loadShipperPoolWithLoads(deps.prisma.extended),
    ]);

  if (!shipperPool.candidates.length) {
    return {
      success: true,
      message: 'Đã tự động phân công bưu tá thành công cho 0 đơn / kiện hàng',
      assignedCount: 0,
    };
  }

  const shipmentAssignments = unassignedShipments
    .map((shipment) => ({
      shipment,
      bestEmp: pickNextShipperFromPool(shipperPool),
    }))
    .filter(
      (
        item,
      ): item is {
        shipment: (typeof unassignedShipments)[number];
        bestEmp: NonNullable<ReturnType<typeof pickNextShipperFromPool>>;
      } => Boolean(item.bestEmp),
    );

  const orderAssignments = ordersWithoutShipment
    .map((order) => ({ order, bestEmp: pickNextShipperFromPool(shipperPool) }))
    .filter(
      (
        item,
      ): item is {
        order: (typeof ordersWithoutShipment)[number];
        bestEmp: NonNullable<ReturnType<typeof pickNextShipperFromPool>>;
      } => Boolean(item.bestEmp),
    );

  const CHUNK_SIZE = 50;
  for (let i = 0; i < shipmentAssignments.length; i += CHUNK_SIZE) {
    const chunk = shipmentAssignments.slice(i, i + CHUNK_SIZE);
    await deps.prisma.extendedTransaction(async (tx) => {
      await Promise.all([
        ...chunk.map(({ shipment, bestEmp }) =>
          tx.shipment.update({
            where: { id: shipment.id },
            data: {
              carrierId: bestEmp.id,
              carrierType: 'employee',
              status: ShipmentStatus.assigned,
              notes: `Hệ thống tự động phân công cho ${bestEmp.fullName} (${bestEmp.employeeCode}) - Phòng Vận chuyển & Giao nhận`,
            },
          }),
        ),
        tx.shipmentEvent.createMany({
          data: chunk.map(({ shipment, bestEmp }) => ({
            shipmentId: shipment.id,
            status: ShipmentStatus.assigned,
            location: 'Trung tâm phân phối MIVA Hub',
            description: `Hệ thống tự động phân công kiện hàng cho nhân sự ${bestEmp.fullName} (${bestEmp.employeeCode}) (Phòng Vận chuyển & Giao nhận)`,
            actorRole: user.role,
            actorId: user.userID,
          })),
        }),
        tx.orderStatusHistory.createMany({
          data: chunk.map(({ shipment, bestEmp }) => ({
            orderId: shipment.orderId,
            employeeId: bestEmp.id,
            fromStatus: shipment.order.status,
            toStatus: shipment.order.status,
            note: `[Tự động phân công] Hệ thống phân công bưu tá [${bestEmp.fullName} / ${bestEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách kiện ${shipment.trackingNumber}`,
          })),
        }),
      ]);
    });

    for (const { shipment, bestEmp } of chunk) {
      const payload = {
        shipmentId: shipment.id,
        orderId: shipment.orderId,
        status: ShipmentStatus.assigned,
      };
      deps.realtime.emitToAdmins('shipment:updated', payload);
      deps.realtime.emitToEmployees('shipment:updated', payload);
      deps.realtime.emitToUser(bestEmp.id, 'shipment:updated', payload);
    }
  }

  for (let i = 0; i < orderAssignments.length; i += CHUNK_SIZE) {
    const chunk = orderAssignments.slice(i, i + CHUNK_SIZE);
    await deps.prisma.extendedTransaction(async (tx) => {
      await Promise.all([
        ...chunk.map(({ order, bestEmp }) =>
          createShipmentWithInitialEvent(tx, {
            orderId: order.id,
            carrierId: bestEmp.id,
            status: ShipmentStatus.assigned,
            shippingAddress: order.shippingAddress,
            receiverName: order.receiverName,
            receiverPhone: order.receiverPhone,
            notes: `Hệ thống tự động phân công cho ${bestEmp.fullName} (${bestEmp.employeeCode}) - Phòng Vận chuyển & Giao nhận`,
            eventLocation: 'Trung tâm phân phối MIVA Hub',
            eventDescription: `Hệ thống tự động phân công kiện hàng cho bưu tá ${bestEmp.fullName} (${bestEmp.employeeCode}) (Phòng Vận chuyển & Giao nhận)`,
            actorRole: user.role,
            actorId: user.userID,
          }),
        ),
        tx.orderStatusHistory.createMany({
          data: chunk.map(({ order, bestEmp }) => ({
            orderId: order.id,
            employeeId: bestEmp.id,
            fromStatus: order.status,
            toStatus: order.status,
            note: `[Tự động phân công] Hệ thống phân công bưu tá [${bestEmp.fullName} / ${bestEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận đơn hàng`,
          })),
        }),
      ]);
    });
  }

  const count = shipmentAssignments.length + orderAssignments.length;
  return {
    success: true,
    message: `Đã tự động phân công bưu tá thành công cho ${count} đơn / kiện hàng`,
    assignedCount: count,
  };
}
