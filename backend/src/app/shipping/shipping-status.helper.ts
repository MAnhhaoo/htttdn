import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ShipmentStatus,
} from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import { PrismaService } from 'src/common/prisma/prisma.service';
import { CARRIER_SUMMARY_SELECT } from 'src/common/prisma/prisma-selects.const';
import {
  NotificationsService,
  type OrderNotificationInput,
  SHIPMENT_STATUS_LABELS,
} from '../notifications/notifications.service';
import { DEPARTMENT_KEYWORDS, OrdersService } from '../orders/orders.service';
import { RealtimeService } from '../realtime/realtime.service';
import type { UpdateShipmentStatusDto } from './dto/shipping.dto';

export interface ShippingDeps {
  prisma: PrismaService;
  realtime: RealtimeService;
  orders: OrdersService;
  notifications?: NotificationsService;
}

export const SHIPMENT_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  pending: ['assigned', 'picking_up', 'failed', 'returned'],
  assigned: ['picking_up', 'in_transit', 'failed', 'returned'],
  picking_up: ['in_transit', 'out_for_delivery', 'failed', 'returned'],
  in_transit: ['out_for_delivery', 'delivered', 'failed', 'returned'],
  out_for_delivery: ['delivered', 'failed', 'returned'],
  failed: ['assigned', 'picking_up', 'out_for_delivery', 'returned'],
  delivered: [],
  returned: [],
};

export function getDefaultShipmentDescription(
  status: ShipmentStatus,
  failedReason?: string | null,
): string {
  const map: Record<ShipmentStatus, string> = {
    pending: 'Vận đơn đang chờ tiếp nhận',
    assigned: 'Đã phân công nhân viên điều phối vận chuyển',
    picking_up: 'Nhân viên đang lấy hàng tại kho nhà bán hàng (Vendor)',
    in_transit: 'Kiện hàng đang được luân chuyển tại Hub phân loại MIVA',
    out_for_delivery: 'Nhân viên đang trên đường giao hàng đến người nhận',
    delivered: 'Kiện hàng đã giao thành công cho khách hàng',
    failed: `Giao hàng không thành công: ${failedReason || 'Không liên lạc được người nhận'}`,
    returned: 'Kiện hàng đã được hoàn trả về kho',
  };
  return map[status] || 'Cập nhật trạng thái vận đơn';
}

export async function emitShipmentEvent(
  deps: Pick<ShippingDeps, 'prisma' | 'realtime'>,
  shipment: {
    id: string;
    orderId: string;
    status: ShipmentStatus;
    carrierId: string | null;
  },
  preloadedOrder?: {
    clientId: string;
    vendorOrders: Array<{ vendorId: string }>;
  } | null,
) {
  const payload = {
    shipmentId: shipment.id,
    orderId: shipment.orderId,
    status: shipment.status,
  };
  deps.realtime.emitToAdmins('shipment:updated', payload);
  deps.realtime.emitToEmployees('shipment:updated', payload);
  if (shipment.carrierId) {
    deps.realtime.emitToUser(shipment.carrierId, 'shipment:updated', payload);
  }
  const order =
    preloadedOrder !== undefined
      ? preloadedOrder
      : await deps.prisma.extended.order.findUnique({
          where: { id: shipment.orderId },
          select: {
            clientId: true,
            vendorOrders: { select: { vendorId: true } },
          },
        });
  if (order) {
    deps.realtime.emitToUser(order.clientId, 'shipment:updated', payload);
    for (const { vendorId } of order.vendorOrders) {
      deps.realtime.emitToVendor(vendorId, 'shipment:updated', payload);
    }
  }
}

export async function assertShipmentAssigned(
  prisma: PrismaService,
  shipment: {
    carrierId: string | null;
    orderId?: string;
  },
  user?: UserInfo,
) {
  if (!user || user.role === 'admin') return;

  if (user.role === 'employee') {
    const emp = await prisma.extended.employee.findUnique({
      where: { id: user.userID },
      select: { id: true, department: true, assignedOrderScope: true },
    });

    if (!emp) {
      throw new ForbiddenException('Không tìm thấy thông tin nhân viên');
    }

    if (
      !emp.department?.includes(DEPARTMENT_KEYWORDS.SHIPPING) &&
      !emp.department?.includes(DEPARTMENT_KEYWORDS.DELIVERY)
    ) {
      throw new ForbiddenException(
        'Chỉ nhân viên thuộc Phòng Vận chuyển & Giao nhận (Bưu tá) mới quản lý phần giao hàng',
      );
    }

    if (shipment.carrierId !== user.userID) {
      throw new ForbiddenException(
        'Bạn chỉ được xem và xử lý vận đơn được phân công cho mình',
      );
    }
  }
}

function buildShipmentStatusNotifications(params: {
  shipment: {
    id: string;
    orderId: string;
    trackingNumber: string;
    order: {
      orderCode: string;
      clientId: string;
      assignedEmployeeId: string | null;
    };
    vendorOrder: { vendorId: string } | null;
  };
  dto: UpdateShipmentStatusDto;
  user: UserInfo;
  exceptionEmp: { id: string } | null;
}): OrderNotificationInput[] {
  const { shipment, dto, user, exceptionEmp } = params;
  const shipLabel = SHIPMENT_STATUS_LABELS[dto.status] || dto.status;
  const orderCode = shipment.order.orderCode;
  const reasonSuffix = dto.failedReason ? ` (${dto.failedReason})` : '';
  const baseData = {
    orderId: shipment.orderId,
    orderCode,
    shipmentId: shipment.id,
    trackingNumber: shipment.trackingNumber,
    status: dto.status,
  };
  const shipNotifs: OrderNotificationInput[] = [];

  if (shipment.order.clientId) {
    shipNotifs.push({
      clientId: shipment.order.clientId,
      title: `Cập nhật giao hàng #${orderCode}`,
      content: `Vận đơn ${shipment.trackingNumber} (đơn #${orderCode}) đã chuyển sang trạng thái "${shipLabel}"${reasonSuffix}.`,
      data: { ...baseData, event: 'shipment_updated' },
    });
  }

  if (shipment.vendorOrder?.vendorId) {
    shipNotifs.push({
      vendorId: shipment.vendorOrder.vendorId,
      title: `Vận đơn #${shipment.trackingNumber}: ${shipLabel}`,
      content: `Bưu tá đã cập nhật vận đơn ${shipment.trackingNumber} (đơn #${orderCode}) sang trạng thái "${shipLabel}"${reasonSuffix}.`,
      data: { ...baseData, event: 'shipment_updated' },
    });
  }

  if (
    shipment.order.assignedEmployeeId &&
    !(
      user.role === 'employee' &&
      user.userID === shipment.order.assignedEmployeeId
    )
  ) {
    shipNotifs.push({
      employeeId: shipment.order.assignedEmployeeId,
      title: `Vận đơn #${shipment.trackingNumber}: ${shipLabel}`,
      content: `Vận đơn ${shipment.trackingNumber} thuộc đơn #${orderCode} đã cập nhật: "${shipLabel}"${reasonSuffix}.`,
      data: { ...baseData, event: 'shipment_updated' },
    });
  }

  if (exceptionEmp) {
    shipNotifs.push({
      employeeId: exceptionEmp.id,
      title: `Sự cố vận đơn #${shipment.trackingNumber}`,
      content: `Vận đơn ${shipment.trackingNumber} (đơn #${orderCode}) phát sinh sự cố${reasonSuffix || `: ${shipLabel}`}. Hồ sơ đã chuyển cho bạn xử lý.`,
      data: { ...baseData, event: 'shipment_exception' },
    });
  }

  return shipNotifs;
}

export async function executeUpdateShipmentStatus(
  deps: ShippingDeps,
  id: string,
  dto: UpdateShipmentStatusDto,
  user: UserInfo,
) {
  const shipment = await deps.prisma.extended.shipment.findUnique({
    where: { id },
    include: {
      order: { include: { payment: true } },
      vendorOrder: true,
      carrier: { select: CARRIER_SUMMARY_SELECT },
    },
  });

  if (!shipment) {
    throw new NotFoundException('Không tìm thấy vận đơn');
  }
  await assertShipmentAssigned(deps.prisma, shipment, user);
  if (shipment.status === dto.status) return shipment;

  if (
    shipment.order.status === OrderStatus.cancelled ||
    shipment.order.status === OrderStatus.completed
  ) {
    throw new BadRequestException(
      'Đơn hàng đã kết thúc, không thể thay đổi vận đơn',
    );
  }
  if (!SHIPMENT_TRANSITIONS[shipment.status].includes(dto.status)) {
    throw new BadRequestException(
      `Không thể chuyển vận đơn từ ${shipment.status} sang ${dto.status}`,
    );
  }
  if (
    shipment.order.status === OrderStatus.pending &&
    dto.status !== ShipmentStatus.failed &&
    dto.status !== ShipmentStatus.returned
  ) {
    throw new BadRequestException('Chờ xác nhận đơn hàng trước khi vận chuyển');
  }

  if (
    (dto.status === ShipmentStatus.picking_up ||
      dto.status === ShipmentStatus.in_transit ||
      dto.status === ShipmentStatus.out_for_delivery) &&
    shipment.vendorOrder &&
    !['ready_for_pickup', 'shipping', 'delivered'].includes(
      shipment.vendorOrder.status,
    )
  ) {
    throw new BadRequestException(
      'Vendor chưa xác nhận đóng gói xong kiện hàng. Bưu tá chỉ có thể tiếp nhận sau khi Vendor hoàn tất đóng gói và sẵn sàng bàn giao.',
    );
  }

  if (dto.status === ShipmentStatus.returned) {
    const deliveredSiblingCount = await deps.prisma.extended.shipment.count({
      where: {
        orderId: shipment.orderId,
        id: { not: id },
        status: ShipmentStatus.delivered,
      },
    });
    if (deliveredSiblingCount === 0) {
      await deps.orders.updateStatus(
        shipment.orderId,
        {
          status: OrderStatus.cancelled,
          note: dto.description || dto.failedReason || 'Hoàn hàng về kho',
        },
        user,
        { allowCourierReturn: true },
      );
      const returned = await deps.prisma.extended.shipment.findUniqueOrThrow({
        where: { id },
      });
      await emitShipmentEvent(deps, returned);
      return returned;
    }
  }

  const defaultDesc = getDefaultShipmentDescription(
    dto.status,
    dto.failedReason,
  );
  const isDelivered = dto.status === ShipmentStatus.delivered;

  const result = await deps.prisma
    .extendedTransaction(
      async (tx) => {
        const updatedShipment = await tx.shipment.update({
          where: { id, status: shipment.status },
          data: {
            status: dto.status,
            notes: dto.notes !== undefined ? dto.notes : shipment.notes,
            failedReason: dto.failedReason || null,
            deliveredAt: isDelivered ? new Date() : shipment.deliveredAt,
          },
        });

        await tx.shipmentEvent.create({
          data: {
            shipmentId: id,
            status: dto.status,
            location: dto.location || 'MIVA Logistics Hub',
            description: dto.description || defaultDesc,
            actorRole: user.role,
            actorId: user.userID,
          },
        });

        let surveyNotifications: Awaited<
          ReturnType<OrdersService['deliverOrderCompletedSurveys']>
        > = [];

        if (isDelivered) {
          const [, remainingUndelivered] = await Promise.all([
            shipment.vendorOrderId
              ? tx.vendorOrder.update({
                  where: { id: shipment.vendorOrderId },
                  data: { status: 'delivered' },
                })
              : Promise.resolve(null),
            tx.shipment.count({
              where: {
                orderId: shipment.orderId,
                id: { not: id },
                status: { not: ShipmentStatus.delivered },
              },
            }),
          ]);

          if (remainingUndelivered === 0) {
            await tx.order.update({
              where: { id: shipment.orderId },
              data: { status: OrderStatus.completed },
            });

            if (
              shipment.order.payment?.method === PaymentMethod.cod &&
              shipment.order.payment.status === PaymentStatus.pending
            ) {
              await tx.payment.update({
                where: { orderId: shipment.orderId },
                data: { status: PaymentStatus.paid, paidAt: new Date() },
              });
            }

            let carrierDisplay = user.fullName || user.userID;
            if (shipment.carrier?.fullName) {
              carrierDisplay = `${shipment.carrier.fullName} / ${shipment.carrier.employeeCode || shipment.carrier.id.slice(0, 8)}`;
            } else if (user.role === 'employee') {
              const emp = await tx.employee.findUnique({
                where: { id: user.userID },
              });
              if (emp) {
                carrierDisplay = `${emp.fullName} / ${emp.employeeCode}`;
              }
            }

            await tx.orderStatusHistory.create({
              data: {
                orderId: shipment.orderId,
                fromStatus: shipment.order.status,
                toStatus: OrderStatus.completed,
                note: `Toàn bộ các kiện hàng đã được giao thành công bởi nhân viên [${carrierDisplay}]`,
                ...(user.role === 'admin' ? { adminId: user.userID } : {}),
                ...(user.role === 'employee'
                  ? { employeeId: user.userID }
                  : {}),
              },
            });

            surveyNotifications =
              await deps.orders.deliverOrderCompletedSurveys(
                tx,
                shipment.orderId,
              );
          }
        } else if (
          dto.status === ShipmentStatus.out_for_delivery ||
          dto.status === ShipmentStatus.in_transit ||
          dto.status === ShipmentStatus.picking_up
        ) {
          if (shipment.vendorOrderId) {
            await tx.vendorOrder.updateMany({
              where: {
                id: shipment.vendorOrderId,
                status: { notIn: ['delivered', 'cancelled'] },
              },
              data: { status: 'shipping' },
            });
          }
          if (
            shipment.order.status === OrderStatus.confirmed ||
            shipment.order.status === OrderStatus.processing
          ) {
            await tx.order.update({
              where: { id: shipment.orderId },
              data: { status: OrderStatus.shipping },
            });
          }
        } else if (dto.status === ShipmentStatus.returned) {
          if (shipment.vendorOrderId) {
            const parcelClaim = await tx.vendorOrder.updateMany({
              where: {
                id: shipment.vendorOrderId,
                status: { notIn: ['delivered', 'cancelled'] },
              },
              data: { status: 'cancelled' },
            });
            if (parcelClaim.count > 0) {
              const parcelDetails = await tx.orderDetail.findMany({
                where: { vendorOrderId: shipment.vendorOrderId },
                select: { productVariantId: true, quantity: true },
              });
              await Promise.all(
                parcelDetails.map((detail) =>
                  tx.productVariant.update({
                    where: { id: detail.productVariantId },
                    data: { stock: { increment: detail.quantity } },
                  }),
                ),
              );
            }
          }
        }

        let exceptionEmp: {
          id: string;
          fullName: string;
          employeeCode: string;
          department: string;
        } | null = null;
        if (
          dto.status === ShipmentStatus.failed ||
          dto.status === ShipmentStatus.returned
        ) {
          exceptionEmp = await deps.orders.findBestExceptionEmployee(tx);

          if (exceptionEmp) {
            await tx.order.update({
              where: { id: shipment.orderId },
              data: { assignedEmployeeId: exceptionEmp.id },
            });
            await tx.orderStatusHistory.create({
              data: {
                orderId: shipment.orderId,
                employeeId: exceptionEmp.id,
                fromStatus: shipment.order.status,
                toStatus: shipment.order.status,
                note: `[Sự cố vận đơn] Vận đơn #${shipment.trackingNumber} phát sinh sự cố (${dto.failedReason || defaultDesc}). Hồ sơ sự cố được chuyển tới chuyên viên [${exceptionEmp.fullName} / ${exceptionEmp.employeeCode}] (Bộ phận Xử lý Sự cố & Ngoại lệ Đơn) giải quyết`,
              },
            });
          }
        }

        return { updatedShipment, exceptionEmp, surveyNotifications };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    )
    .catch((error) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2025'].includes(error.code)
      ) {
        throw new ConflictException(
          'Vận đơn vừa thay đổi, vui lòng tải lại và thử lại',
        );
      }
      throw error;
    });

  await emitShipmentEvent(deps, result.updatedShipment);
  deps.orders.emitSurveyNotifications(result.surveyNotifications);

  if (deps.notifications) {
    const shipNotifs = buildShipmentStatusNotifications({
      shipment,
      dto,
      user,
      exceptionEmp: result.exceptionEmp,
    });
    await deps.notifications.notifyOrderUpdates(shipNotifs);
  }
  if (result.exceptionEmp) {
    deps.realtime.emitToUser(result.exceptionEmp.id, 'order:exception', {
      orderId: shipment.orderId,
      shipmentId: id,
      trackingNumber: shipment.trackingNumber,
      reason: dto.failedReason || 'Giao hàng không thành công',
    });
    deps.realtime.emitToEmployees('order:exception', {
      orderId: shipment.orderId,
      shipmentId: id,
    });
  }
  return result.updatedShipment;
}
