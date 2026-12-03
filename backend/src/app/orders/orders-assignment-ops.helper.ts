import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma, ShipmentStatus } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import { AssignOrderDto } from './dto/assign-order.dto';
import {
  DEPARTMENT_KEYWORDS,
  isExceptionDept,
  isHandlingDept,
  isShippingDept,
  loadShipperPoolWithLoads,
  pickNextShipperFromPool,
} from './order-assignment.helper';
import {
  createShipmentWithInitialEvent,
  emitOrderRealtime,
  findBatchSiblingOrders,
  orderInclude,
  type OrdersDeps,
  type OrderWithRelations,
} from './orders.types';

export async function pickRandomActiveEmployee(
  prisma: PrismaService,
  departmentKeyword: string,
  tx?: Prisma.TransactionClient,
  excludeEmployeeId?: string,
) {
  const client = tx || (prisma.extended as unknown as Prisma.TransactionClient);
  const candidates = await client.employee.findMany({
    where: {
      status: 'active',
      deletedAt: null,
      department: { contains: departmentKeyword, mode: 'insensitive' },
      ...(excludeEmployeeId ? { id: { not: excludeEmployeeId } } : {}),
    },
    select: {
      id: true,
      fullName: true,
      employeeCode: true,
      department: true,
      phone: true,
    },
  });
  if (!candidates.length) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function findBestHandlingEmployee(
  prisma: PrismaService,
  tx?: Prisma.TransactionClient,
  excludeEmployeeId?: string,
) {
  return pickRandomActiveEmployee(
    prisma,
    DEPARTMENT_KEYWORDS.VENDOR_COORDINATION,
    tx,
    excludeEmployeeId,
  );
}

export function findBestExceptionEmployee(
  prisma: PrismaService,
  tx?: Prisma.TransactionClient,
) {
  return pickRandomActiveEmployee(prisma, DEPARTMENT_KEYWORDS.EXCEPTION, tx);
}

export async function findBestShipperEmployee(
  prisma: PrismaService,
  tx?: Prisma.TransactionClient,
  excludeEmployeeId?: string,
  preferExcludeIds?: string[],
  extraLoadMap?: Map<string, number>,
) {
  const client = tx || (prisma.extended as unknown as Prisma.TransactionClient);
  const pool = await loadShipperPoolWithLoads(client, { excludeEmployeeId });
  return pickNextShipperFromPool(pool, {
    excludeEmployeeId,
    preferExcludeIds,
    extraLoadMap,
    incrementLoad: false,
  });
}

async function assignShipmentsInTx(
  tx: Prisma.TransactionClient,
  order: {
    id: string;
    shippingAddress: string | null;
    receiverName: string | null;
    receiverPhone: string | null;
  },
  employee: { id: string; fullName: string; employeeCode: string },
  dto: AssignOrderDto,
  user: UserInfo,
) {
  const shipments = await tx.shipment.findMany({
    where: { orderId: order.id },
  });
  const desc = `Admin chỉ định bưu tá giao nhận ${employee.fullName} (${employee.employeeCode})${dto.note ? `: ${dto.note}` : ''}`;

  if (!shipments.length) {
    await createShipmentWithInitialEvent(tx, {
      orderId: order.id,
      carrierId: employee.id,
      status: ShipmentStatus.assigned,
      shippingAddress: order.shippingAddress,
      receiverName: order.receiverName,
      receiverPhone: order.receiverPhone,
      notes:
        dto.note ||
        `Admin chỉ định bưu tá ${employee.fullName} (${employee.employeeCode})`,
      eventLocation: 'Trung tâm điều phối MIVA Hub',
      eventDescription: desc,
      actorRole: user.role,
      actorId: user.userID,
    });
    return;
  }

  for (const s of shipments) {
    const nextStatus =
      s.status === ShipmentStatus.pending ? ShipmentStatus.assigned : s.status;
    await tx.shipment.update({
      where: { id: s.id },
      data: {
        carrierId: employee.id,
        carrierType: 'employee',
        status: nextStatus,
        notes: dto.note
          ? `${s.notes ? s.notes + '\n' : ''}${dto.note}`
          : s.notes,
      },
    });
    await tx.shipmentEvent.create({
      data: {
        shipmentId: s.id,
        status: nextStatus,
        location: 'Trung tâm điều phối MIVA Hub',
        description: desc,
        actorRole: user.role,
        actorId: user.userID,
      },
    });
  }
}

async function emitAssignmentNotifications(
  deps: OrdersDeps,
  updated: OrderWithRelations,
  updatedSiblings: OrderWithRelations[],
  employee: { id: string },
  flags: { isShipper: boolean; isHandling: boolean; isException: boolean },
  note?: string,
) {
  emitOrderRealtime(deps.realtime, updated, 'order:updated');
  for (const sib of updatedSiblings) {
    emitOrderRealtime(deps.realtime, sib, 'order:updated');
  }

  if (flags.isShipper) {
    const firstShipment = updated.shipments?.[0];
    deps.realtime.emitToUser(employee.id, 'shipment:assigned', {
      shipmentId: firstShipment?.id,
      orderId: updated.id,
      orderCode: updated.orderCode,
      trackingNumber: firstShipment?.trackingNumber,
    });
  } else if (flags.isHandling) {
    deps.realtime.emitToUser(employee.id, 'order:assigned', {
      orderId: updated.id,
      orderCode: updated.orderCode,
    });
  } else if (flags.isException) {
    deps.realtime.emitToUser(employee.id, 'order:exception', {
      orderId: updated.id,
      orderCode: updated.orderCode,
      reason: note || 'Admin chỉ định xử lý sự cố',
    });
  }

  if (deps.notifications) {
    const siblingNote =
      flags.isHandling && updatedSiblings.length > 0
        ? ` (gồm ${updatedSiblings.length + 1} đơn cùng lượt đặt)`
        : '';
    const assignTitle = flags.isShipper
      ? `Phân công giao vận đơn #${updated.orderCode}`
      : flags.isException
        ? `Phân công xử lý sự cố đơn #${updated.orderCode}`
        : `Phân công tiếp nhận đơn #${updated.orderCode}`;
    await deps.notifications.notifyOrderUpdates([
      {
        employeeId: employee.id,
        title: assignTitle,
        content: `Admin vừa phân công bạn phụ trách đơn hàng #${updated.orderCode}${siblingNote}${note ? `. Ghi chú: ${note}` : ''}.`,
        data: {
          orderId: updated.id,
          orderCode: updated.orderCode,
          shipmentId: updated.shipments?.[0]?.id,
          event: flags.isShipper ? 'shipment_assigned' : 'order_assigned',
        },
      },
    ]);
  }
}

export async function assignOrderToEmployee(
  deps: OrdersDeps,
  id: string,
  dto: AssignOrderDto,
  user: UserInfo,
) {
  const [order, employee] = await Promise.all([
    deps.prisma.extended.order.findUnique({
      where: { id },
      include: { shipments: true, vendorOrders: true },
    }),
    deps.prisma.extended.employee.findUnique({
      where: { id: dto.employeeId },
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
  if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
  if (
    order.status === OrderStatus.completed ||
    order.status === OrderStatus.cancelled
  ) {
    throw new BadRequestException('Không thể phân công đơn hàng đã kết thúc');
  }
  if (!employee) {
    throw new NotFoundException('Không tìm thấy nhân viên được chỉ định');
  }
  if (employee.status !== 'active' || employee.deletedAt) {
    throw new BadRequestException(
      'Nhân viên được chỉ định không còn hoạt động',
    );
  }

  const isShipper = isShippingDept(employee.department);
  const isHandling = isHandlingDept(employee.department);
  const isException = isExceptionDept(employee.department);
  const noteSuffix = dto.note ? `. Ghi chú: ${dto.note}` : '';
  const historyNote = isShipper
    ? `[Chỉ định Bưu tá] Admin đã phân công bưu tá [${employee.fullName} / ${employee.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách vận chuyển giao nhận${noteSuffix}`
    : isHandling
      ? `[Chỉ định Điều phối] Admin đã phân công nhân viên [${employee.fullName} / ${employee.employeeCode}] (Bộ phận Điều phối & Liên kết Vendor) phụ trách tiếp nhận & liên kết Vendor${noteSuffix}`
      : isException
        ? `[Chỉ định Xử lý Sự cố] Admin đã phân công chuyên viên [${employee.fullName} / ${employee.employeeCode}] (Bộ phận Xử lý Sự cố & Ngoại lệ Đơn) tiếp nhận & xử lý sự cố${noteSuffix}`
        : `[Điều phối Admin] Đã phân công đơn hàng cho nhân viên [${employee.fullName} / ${employee.employeeCode}] (${employee.department || 'Bộ phận Vận hành'})${noteSuffix}`;

  const { updatedPrimary: updated, updatedSiblings } =
    await deps.prisma.extendedTransaction(async (tx) => {
      if (isShipper) {
        await assignShipmentsInTx(tx, order, employee, dto, user);
      }

      let targetOrders: Array<{ id: string; status: OrderStatus }> = [order];
      if (isHandling) {
        const siblings = await findBatchSiblingOrders(tx, order);
        const activeSiblings = siblings.filter(
          (s) =>
            s.id === id ||
            (s.status !== OrderStatus.completed &&
              s.status !== OrderStatus.cancelled),
        );
        if (activeSiblings.length > 0) targetOrders = activeSiblings;
      }

      if (!isShipper) {
        await tx.order.updateMany({
          where: { id: { in: targetOrders.map((t) => t.id) } },
          data: { assignedEmployeeId: employee.id },
        });
      }

      for (const target of targetOrders) {
        const siblingSuffix =
          isHandling && targetOrders.length > 1
            ? ` (Dùng chung 1 điều phối viên cho ${targetOrders.length} đơn con)`
            : '';
        await tx.orderStatusHistory.create({
          data: {
            orderId: target.id,
            ...(user.role === 'admin' ? { adminId: user.userID } : {}),
            employeeId: employee.id,
            fromStatus: target.status,
            toStatus: target.status,
            note: `${historyNote}${siblingSuffix}`,
          },
        });
      }

      const updatedPrimary = await tx.order.findUniqueOrThrow({
        where: { id },
        include: orderInclude,
      });
      const siblingIds = targetOrders
        .map((t) => t.id)
        .filter((sid) => sid !== id);
      const siblings =
        siblingIds.length > 0 && typeof tx.order.findMany === 'function'
          ? await tx.order.findMany({
              where: { id: { in: siblingIds } },
              include: orderInclude,
            })
          : [];
      return { updatedPrimary, updatedSiblings: siblings };
    });

  await emitAssignmentNotifications(
    deps,
    updated,
    updatedSiblings,
    employee,
    { isShipper, isHandling, isException },
    dto.note,
  );
  return updated;
}

export async function autoAssignSingleOrder(
  deps: OrdersDeps,
  id: string,
  user: UserInfo,
  departmentType?: 'handling' | 'shipping' | 'exception',
) {
  const order = await deps.prisma.extended.order.findUnique({
    where: { id },
    include: { shipments: true },
  });
  if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

  let targetDept = departmentType;
  if (!targetDept) {
    const hasFailedShipment = order.shipments?.some(
      (s) =>
        s.status === ShipmentStatus.failed ||
        s.status === ShipmentStatus.returned,
    );
    const hasCarrier = order.shipments?.some((s) => Boolean(s.carrierId));
    if (order.status === OrderStatus.cancelled || hasFailedShipment) {
      targetDept = 'exception';
    } else if (!hasCarrier || order.status === OrderStatus.shipping) {
      targetDept = 'shipping';
    } else {
      targetDept = 'handling';
    }
  }

  const candidate =
    targetDept === 'exception'
      ? await findBestExceptionEmployee(deps.prisma)
      : targetDept === 'shipping'
        ? await findBestShipperEmployee(deps.prisma)
        : await findBestHandlingEmployee(deps.prisma);

  const deptTitle =
    targetDept === 'exception'
      ? 'Bộ phận Xử lý Sự cố & Ngoại lệ Đơn'
      : targetDept === 'shipping'
        ? 'Phòng Vận chuyển & Giao nhận'
        : 'Bộ phận Điều phối & Liên kết Vendor';

  if (!candidate) {
    throw new BadRequestException(
      `Không tìm thấy nhân viên đang hoạt động thuộc ${deptTitle}`,
    );
  }

  const note = `Hệ thống tự động phân công ngẫu nhiên nhân sự thuộc ${deptTitle}: ${candidate.fullName} (${candidate.employeeCode})`;
  return assignOrderToEmployee(
    deps,
    id,
    { employeeId: candidate.id, note },
    user,
  );
}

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
