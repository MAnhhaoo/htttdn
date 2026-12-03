import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ShipmentStatus } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import {
  loadShipperPoolWithLoads,
  pickNextShipperFromPool,
} from '../orders/order-assignment.helper';
import type { AssignCarrierDto } from './dto/shipping.dto';
import { emitShipmentEvent, type ShippingDeps } from './shipping-status.helper';

const NON_REASSIGNABLE_STATUSES: ReadonlySet<ShipmentStatus> = new Set([
  ShipmentStatus.in_transit,
  ShipmentStatus.out_for_delivery,
  ShipmentStatus.delivered,
  ShipmentStatus.returned,
]);

export async function executeAssignCarrier(
  deps: ShippingDeps,
  shipment: {
    id: string;
    orderId: string;
    trackingNumber?: string;
    status: ShipmentStatus;
    notes: string | null;
  },
  carrier: {
    id: string;
    fullName: string;
    employeeCode: string;
    department?: string | null;
  },
  dto: AssignCarrierDto,
  user: UserInfo,
) {
  const id = shipment.id;
  const { updated, parentOrder } = await deps.prisma.extendedTransaction(
    async (tx) => {
      const [s, , orderInfo] = await Promise.all([
        tx.shipment.update({
          where: { id },
          data: {
            carrierId: carrier.id,
            carrierType: dto.carrierType || 'employee',
            status: ShipmentStatus.assigned,
            notes: dto.notes
              ? `${shipment.notes ? shipment.notes + '\n' : ''}${dto.notes}`
              : shipment.notes,
          },
        }),
        tx.shipmentEvent.create({
          data: {
            shipmentId: id,
            status: ShipmentStatus.assigned,
            location: 'Văn phòng điều phối MIVA',
            description: `Đã phân công vận chuyển cho nhân sự ${carrier.fullName} (${carrier.employeeCode}) - ${carrier.department || 'Phòng Vận chuyển & Giao nhận'}`,
            actorRole: user.role,
            actorId: user.userID,
          },
        }),
        tx.order.findUnique({
          where: { id: shipment.orderId },
          select: {
            status: true,
            clientId: true,
            vendorOrders: { select: { vendorId: true } },
          },
        }),
      ]);

      if (orderInfo) {
        await tx.orderStatusHistory.create({
          data: {
            orderId: shipment.orderId,
            employeeId: carrier.id,
            adminId: user.userID,
            fromStatus: orderInfo.status,
            toStatus: orderInfo.status,
            note: `[Chỉ định Bưu tá] Admin đã phân công bưu tá [${carrier.fullName} / ${carrier.employeeCode}] (${carrier.department || 'Phòng Vận chuyển & Giao nhận'}) phụ trách vận chuyển giao nhận${dto.notes ? `. Ghi chú: ${dto.notes}` : ''}`,
          },
        });
      }

      return { updated: s, parentOrder: orderInfo };
    },
  );

  await emitShipmentEvent(deps, updated, parentOrder);
  deps.realtime.emitToAdmins('order:updated', { orderId: shipment.orderId });
  deps.realtime.emitToEmployees('order:updated', {
    orderId: shipment.orderId,
  });
  if (deps.notifications) {
    const trackingCode =
      updated.trackingNumber || shipment.trackingNumber || shipment.id;
    await deps.notifications.notifyOrderUpdates([
      {
        employeeId: carrier.id,
        title: `Phân công giao vận đơn #${trackingCode}`,
        content: `Admin vừa phân công bạn phụ trách giao vận đơn ${trackingCode}${dto.notes ? `. Ghi chú: ${dto.notes}` : ''}.`,
        data: {
          orderId: shipment.orderId,
          shipmentId: shipment.id,
          trackingNumber: trackingCode,
          event: 'shipment_assigned',
        },
      },
    ]);
  }
  return updated;
}

export async function assignShipmentCarrier(
  deps: ShippingDeps,
  id: string,
  dto: AssignCarrierDto,
  user: UserInfo,
) {
  if (user.role !== 'admin') {
    throw new ForbiddenException('Chỉ Admin được phân công vận chuyển');
  }

  const [shipment, carrier] = await Promise.all([
    deps.prisma.extended.shipment.findUnique({ where: { id } }),
    deps.prisma.extended.employee.findUnique({
      where: { id: dto.carrierId },
      select: {
        id: true,
        fullName: true,
        employeeCode: true,
        phone: true,
        department: true,
        status: true,
        deletedAt: true,
      },
    }),
  ]);

  if (!shipment) {
    throw new NotFoundException('Không tìm thấy vận đơn');
  }
  if (!carrier) {
    throw new NotFoundException('Không tìm thấy nhân viên vận chuyển');
  }
  if (NON_REASSIGNABLE_STATUSES.has(shipment.status)) {
    throw new BadRequestException(
      'Không thể phân công lại vận đơn đang giao hoặc đã kết thúc',
    );
  }
  if (carrier.status !== 'active' || carrier.deletedAt) {
    throw new BadRequestException('Nhân viên không còn hoạt động');
  }

  return executeAssignCarrier(deps, shipment, carrier, dto, user);
}

export async function randomAssignShipmentCarrier(
  deps: ShippingDeps,
  id: string,
  user: UserInfo,
) {
  if (user.role !== 'admin') {
    throw new ForbiddenException('Chỉ Admin được phân công vận chuyển');
  }

  const [shipment, shipperPool] = await Promise.all([
    deps.prisma.extended.shipment.findUnique({ where: { id } }),
    loadShipperPoolWithLoads(deps.prisma.extended, {
      fallbackToAnyActive: true,
    }),
  ]);
  if (!shipment) {
    throw new NotFoundException('Không tìm thấy vận đơn');
  }
  if (NON_REASSIGNABLE_STATUSES.has(shipment.status)) {
    throw new BadRequestException(
      'Không thể phân công lại vận đơn đang giao hoặc đã kết thúc',
    );
  }

  const chosen = pickNextShipperFromPool(shipperPool);
  if (!chosen) {
    throw new NotFoundException(
      'Không tìm thấy nhân viên vận chuyển nào đang hoạt động',
    );
  }

  return executeAssignCarrier(
    deps,
    shipment,
    chosen,
    { carrierId: chosen.id, carrierType: 'employee' },
    user,
  );
}

export async function randomAssignAllShipments(
  deps: ShippingDeps,
  user: UserInfo,
) {
  if (user.role !== 'admin') {
    throw new ForbiddenException('Chỉ Admin được phân công vận chuyển');
  }

  const [unassignedShipments, shipperPool] = await Promise.all([
    deps.prisma.extended.shipment.findMany({
      where: {
        carrierId: null,
        status: { in: [ShipmentStatus.pending, ShipmentStatus.assigned] },
      },
      select: {
        id: true,
        orderId: true,
        trackingNumber: true,
        notes: true,
        order: {
          select: {
            status: true,
            clientId: true,
            vendorOrders: { select: { vendorId: true } },
          },
        },
      },
      take: 200,
    }),
    loadShipperPoolWithLoads(deps.prisma.extended, {
      fallbackToAnyActive: true,
    }),
  ]);

  if (!unassignedShipments.length) {
    return {
      success: true,
      count: 0,
      message: 'Tất cả các vận đơn hợp lệ đã được phân công',
    };
  }

  if (!shipperPool.candidates.length) {
    throw new NotFoundException(
      'Không tìm thấy nhân viên vận chuyển nào đang hoạt động',
    );
  }

  const assignments = unassignedShipments
    .map((ship) => ({
      ship,
      carrier: pickNextShipperFromPool(shipperPool),
    }))
    .filter(
      (
        item,
      ): item is {
        ship: (typeof unassignedShipments)[number];
        carrier: NonNullable<ReturnType<typeof pickNextShipperFromPool>>;
      } => Boolean(item.carrier),
    );

  const CHUNK_SIZE = 50;
  for (let i = 0; i < assignments.length; i += CHUNK_SIZE) {
    const chunk = assignments.slice(i, i + CHUNK_SIZE);
    await deps.prisma.extendedTransaction(async (tx) => {
      await Promise.all([
        ...chunk.map(({ ship, carrier }) =>
          tx.shipment.update({
            where: { id: ship.id },
            data: {
              carrierId: carrier.id,
              carrierType: 'employee',
              status: ShipmentStatus.assigned,
            },
          }),
        ),
        tx.shipmentEvent.createMany({
          data: chunk.map(({ ship, carrier }) => ({
            shipmentId: ship.id,
            status: ShipmentStatus.assigned,
            location: 'Văn phòng điều phối MIVA',
            description: `Đã phân công vận chuyển cho nhân sự ${carrier.fullName} (${carrier.employeeCode}) - ${carrier.department || 'Phòng Vận chuyển & Giao nhận'}`,
            actorRole: user.role,
            actorId: user.userID,
          })),
        }),
        tx.orderStatusHistory.createMany({
          data: chunk
            .filter(({ ship }) => Boolean(ship.order))
            .map(({ ship, carrier }) => ({
              orderId: ship.orderId,
              employeeId: carrier.id,
              adminId: user.userID,
              fromStatus: ship.order.status,
              toStatus: ship.order.status,
              note: `[Chỉ định Bưu tá] Admin đã phân công bưu tá [${carrier.fullName} / ${carrier.employeeCode}] (${carrier.department || 'Phòng Vận chuyển & Giao nhận'}) phụ trách vận chuyển giao nhận`,
            })),
        }),
      ]);
    });

    for (const { ship, carrier } of chunk) {
      await emitShipmentEvent(
        deps,
        {
          id: ship.id,
          orderId: ship.orderId,
          status: ShipmentStatus.assigned,
          carrierId: carrier.id,
        },
        ship.order,
      );
      deps.realtime.emitToAdmins('order:updated', { orderId: ship.orderId });
      deps.realtime.emitToEmployees('order:updated', {
        orderId: ship.orderId,
      });
    }
    if (deps.notifications) {
      await deps.notifications.notifyOrderUpdates(
        chunk.map(({ ship, carrier }) => ({
          employeeId: carrier.id,
          title: `Phân công giao vận đơn #${ship.trackingNumber}`,
          content: `Admin vừa phân công bạn phụ trách giao vận đơn ${ship.trackingNumber}.`,
          data: {
            orderId: ship.orderId,
            shipmentId: ship.id,
            trackingNumber: ship.trackingNumber,
            event: 'shipment_assigned',
          },
        })),
      );
    }
  }

  const count = assignments.length;
  return {
    success: true,
    count,
    message: `Đã phân công ngẫu nhiên cho ${count} vận đơn`,
  };
}
