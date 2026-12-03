import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShipmentStatus,
  SurveyTriggerType,
  VendorOrderStatus,
} from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import {
  UpdateOrderStatusDto,
  UpdateVendorOrderStatusDto,
} from './dto/update-order-status.dto';
import { findBestExceptionEmployee } from './orders-assignment-ops.helper';
import { getOrderById } from './orders-query.helper';
import { submitPrepaidCancelRequest } from './orders-refund.helper';
import {
  applyCancelledOrderSideEffects,
  assertUpdateStatusAuthorization,
  buildOrderStatusNotifications,
  createEmployeeIncidentNotificationsInTx,
  ensureOrderShipmentInTx,
} from './orders-status-effects.helper';
import { executeUpdateVendorOrderStatus as updateVendorParcelStatus } from './orders-vendor-parcel.helper';
import {
  emitOrderRealtime,
  ORDER_TRANSITIONS,
  orderInclude,
  sanitizeOrderForVendor,
  type OrdersDeps,
  type OrderWithRelations,
} from './orders.types';

export function executeUpdateVendorOrderStatus(
  deps: OrdersDeps,
  id: string,
  dto: UpdateVendorOrderStatusDto,
  user: UserInfo,
) {
  return updateVendorParcelStatus(
    deps,
    id,
    dto,
    user,
    executeUpdateOrderStatus,
  );
}

export async function executeUpdateOrderStatus(
  deps: OrdersDeps,
  id: string,
  dto: UpdateOrderStatusDto,
  user: UserInfo,
  options?: { allowCourierReturn?: boolean },
) {
  const cachedEmp =
    user.role === 'employee'
      ? await deps.prisma.extended.employee.findUnique({
          where: { id: user.userID },
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            department: true,
            permissions: true,
            assignedOrderScope: true,
          },
        })
      : null;

  const current = await getOrderById(
    deps.prisma,
    id,
    user,
    user.role === 'employee' ? cachedEmp : undefined,
  );

  const authOutcome = assertUpdateStatusAuthorization(
    current,
    dto,
    user,
    cachedEmp,
    options,
  );
  if (authOutcome === 'prepaid_cancel_request') {
    return submitPrepaidCancelRequest(deps, current, dto.note, user);
  }

  if (
    dto.status !== current.status &&
    !ORDER_TRANSITIONS[current.status].includes(dto.status)
  ) {
    throw new BadRequestException(
      `Không thể chuyển từ ${current.status} sang ${dto.status}`,
    );
  }
  if (
    dto.status === current.status &&
    (current.status === OrderStatus.cancelled ||
      current.status === OrderStatus.completed)
  ) {
    return current;
  }
  if (
    dto.status === OrderStatus.cancelled &&
    current.shipments.some((s) => s.status === ShipmentStatus.delivered)
  ) {
    throw new BadRequestException(
      'Đơn có kiện đã giao thành công cần xử lý hoàn trả, không thể hủy trực tiếp',
    );
  }

  const result = await deps.prisma.extendedTransaction(async (tx) => {
    const inferredVendorId =
      current.vendorId ||
      current.details.find(
        (d) => d.productVariant?.productColor?.product?.vendorId,
      )?.productVariant?.productColor?.product?.vendorId ||
      null;

    let nextFulfillmentStatus: VendorOrderStatus | undefined;
    if (dto.status === OrderStatus.cancelled) {
      if (current.fulfillmentStatus !== VendorOrderStatus.delivered) {
        nextFulfillmentStatus = VendorOrderStatus.cancelled;
      }
    } else if (dto.status === OrderStatus.completed) {
      nextFulfillmentStatus = VendorOrderStatus.delivered;
    } else if (dto.status === OrderStatus.shipping) {
      if (current.fulfillmentStatus !== VendorOrderStatus.cancelled) {
        nextFulfillmentStatus = VendorOrderStatus.shipping;
      }
    } else if (dto.status === OrderStatus.processing) {
      if (
        current.fulfillmentStatus === VendorOrderStatus.pending ||
        current.fulfillmentStatus === VendorOrderStatus.confirmed
      ) {
        nextFulfillmentStatus = VendorOrderStatus.processing;
      }
    } else if (dto.status === OrderStatus.confirmed) {
      if (current.fulfillmentStatus === VendorOrderStatus.pending) {
        nextFulfillmentStatus = VendorOrderStatus.confirmed;
      }
    }

    const claimed = await tx.order.updateMany({
      where: { id, status: current.status },
      data: {
        status: dto.status,
        ...(nextFulfillmentStatus !== undefined
          ? { fulfillmentStatus: nextFulfillmentStatus }
          : {}),
        ...(!current.vendorId && inferredVendorId
          ? { vendorId: inferredVendorId }
          : {}),
        cancelledAt:
          dto.status === OrderStatus.cancelled ? new Date() : undefined,
      },
    });
    if (!claimed.count) {
      throw new ConflictException(
        'Đơn hàng vừa được cập nhật. Vui lòng tải lại và thử lại',
      );
    }

    if (dto.status === OrderStatus.cancelled) {
      await applyCancelledOrderSideEffects(tx, current, dto, user);
    }
    if (
      dto.status === OrderStatus.completed &&
      current.payment?.method === PaymentMethod.cod &&
      current.payment.status === PaymentStatus.pending
    ) {
      await tx.payment.update({
        where: { orderId: id },
        data: { status: PaymentStatus.paid, paidAt: new Date() },
      });
    }
    if (
      dto.status === OrderStatus.shipping ||
      dto.status === OrderStatus.completed
    ) {
      await tx.shipment.updateMany({
        where: {
          orderId: id,
          status: {
            notIn: [ShipmentStatus.returned, ShipmentStatus.delivered],
          },
        },
        data: {
          status:
            dto.status === OrderStatus.completed
              ? ShipmentStatus.delivered
              : ShipmentStatus.in_transit,
          deliveredAt:
            dto.status === OrderStatus.completed ? new Date() : undefined,
        },
      });
      const shipmentStatus =
        dto.status === OrderStatus.completed
          ? ShipmentStatus.delivered
          : ShipmentStatus.in_transit;
      if (current.shipments.length) {
        await tx.shipmentEvent.createMany({
          data: current.shipments
            .filter(
              (s) =>
                s.status !== ShipmentStatus.returned &&
                s.status !== ShipmentStatus.delivered &&
                s.status !== shipmentStatus,
            )
            .map((s) => ({
              shipmentId: s.id,
              status: shipmentStatus,
              actorRole: user.role,
              actorId: user.userID,
              description:
                dto.note || 'Cập nhật vận đơn theo trạng thái đơn hàng',
            })),
        });
      }
    }
    if (
      (dto.status === OrderStatus.confirmed ||
        dto.status === OrderStatus.processing) &&
      current.shipments.length === 0
    ) {
      await ensureOrderShipmentInTx(tx, current, user);
    }

    const actorData: {
      adminId?: string;
      vendorId?: string;
      clientId?: string;
      employeeId?: string;
    } = {};
    let auditNote = dto.note;
    if (user.role === 'admin') actorData.adminId = user.userID;
    else if (user.role === 'vendor') actorData.vendorId = user.userID;
    else if (user.role === 'client') actorData.clientId = user.userID;
    else if (user.role === 'employee') {
      actorData.employeeId = user.userID;
      auditNote = auditNote ? `[Nhân viên] ${auditNote}` : '[Nhân viên xử lý]';
      await createEmployeeIncidentNotificationsInTx(
        tx,
        current,
        dto,
        user,
        cachedEmp,
      );
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId: id,
        ...actorData,
        fromStatus: current.status,
        toStatus: dto.status,
        note: auditNote,
      },
    });

    const noteLower = (dto.note || '').toLowerCase();
    const isIncident =
      dto.status === OrderStatus.cancelled ||
      [
        'sự cố',
        'khiếu nại',
        'bom hàng',
        'hỏng',
        'lỗi',
        'ngoại lệ',
        'chuyển tiếp',
        'báo cáo sự cố',
      ].some((kw) => noteLower.includes(kw)) ||
      dto.notifyTarget === 'admin';

    let assignedExceptionEmp: {
      id: string;
      fullName: string;
      employeeCode: string;
      department: string;
    } | null = null;
    if (isIncident) {
      assignedExceptionEmp = await findBestExceptionEmployee(deps.prisma, tx);
      if (assignedExceptionEmp) {
        await tx.order.update({
          where: { id },
          data: { assignedEmployeeId: assignedExceptionEmp.id },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: id,
            employeeId: assignedExceptionEmp.id,
            fromStatus: current.status,
            toStatus: dto.status,
            note: `[Chuyển Ban Xử lý Sự cố] Hồ sơ sự cố đơn hàng được chuyển giao cho chuyên viên [${assignedExceptionEmp.fullName} / ${assignedExceptionEmp.employeeCode}] (Bộ phận Xử lý Sự cố & Ngoại lệ Đơn) tiếp nhận và giải quyết`,
          },
        });
      }
    }

    const updated = await tx.order.findUniqueOrThrow({
      where: { id },
      include: orderInclude,
    });
    const surveyNotifications =
      dto.status === OrderStatus.completed
        ? await deps.surveysService.deliverForOrder(
            tx,
            id,
            SurveyTriggerType.after_order_completed,
          )
        : [];
    return { updated, surveyNotifications, assignedExceptionEmp, auditNote };
  });

  emitOrderRealtime(deps.realtime, result.updated, 'order:updated');
  deps.surveysService.emitNotifications(result.surveyNotifications);

  if (deps.notifications) {
    await deps.notifications.notifyOrderUpdates(
      buildOrderStatusNotifications(
        result.updated,
        dto,
        user,
        result.assignedExceptionEmp,
      ),
    );
  }
  if (
    user.role === 'employee' &&
    (dto.notifyTarget === 'admin' || dto.notifyTarget === 'both')
  ) {
    deps.realtime.emitToAdmins('notification:created', {
      orderId: id,
      orderCode: result.updated.orderCode,
    });
  }
  if (result.assignedExceptionEmp) {
    deps.realtime.emitToUser(
      result.assignedExceptionEmp.id,
      'order:exception',
      {
        orderId: id,
        orderCode: result.updated.orderCode,
        note: result.auditNote,
      },
    );
    deps.realtime.emitToEmployees('order:exception', {
      orderId: id,
      orderCode: result.updated.orderCode,
    });
  }
  return user.role === 'vendor'
    ? sanitizeOrderForVendor(result.updated, user.userID)
    : result.updated;
}
