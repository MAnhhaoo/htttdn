import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import {
  formatPaginatedList,
  normalizePagination,
} from 'src/common/utils/paginaton-util/pagintion-util.service';
import { GetOrdersPaginationDto } from './dto/get-order.dto';
import { DEPARTMENT_KEYWORDS, isShippingDept } from './order-assignment.helper';
import {
  groupOrdersByBatchHeaders,
  maskShipmentForVendor,
  orderInclude,
  orderListInclude,
  sanitizeOrderForCourier,
  sanitizeOrderForVendor,
  type SanitizableOrder,
} from './orders.types';

export function listClientOrders(prisma: PrismaService, clientId: string) {
  return prisma.extended.order.findMany({
    where: { clientId },
    include: orderListInclude,
    orderBy: { createdAt: 'desc' },
  });
}

export async function listVendorScopedOrders(
  prisma: PrismaService,
  vendorId: string,
) {
  const { client: _omitClient, ...vendorOrderListInclude } = orderListInclude;
  const orders = await prisma.extended.order.findMany({
    where: {
      OR: [
        { vendorId },
        {
          details: {
            some: {
              productVariant: { productColor: { product: { vendorId } } },
            },
          },
        },
      ],
    },
    include: {
      ...vendorOrderListInclude,
      details: {
        where: {
          productVariant: { productColor: { product: { vendorId } } },
        },
        include: orderInclude.details.include,
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return orders.map((o) => sanitizeOrderForVendor(o, vendorId));
}

export async function listVendorParcels(
  prisma: PrismaService,
  vendorId: string,
) {
  const list = await prisma.extended.order.findMany({
    where: { vendorId },
    include: {
      payment: { select: { method: true, status: true } },
      statusHistory: {
        include: {
          admin: { select: { fullName: true } },
          employee: { select: { fullName: true, employeeCode: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      },
      details: {
        include: {
          productVariant: {
            include: {
              productColor: {
                include: {
                  product: { select: { id: true, name: true, slug: true } },
                },
              },
            },
          },
        },
      },
      shipments: {
        include: {
          carrier: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              employeeCode: true,
            },
          },
          events: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return list.map((o) => {
    const primaryShipment = o.shipments?.[0] ?? null;
    return {
      id: o.id,
      orderId: o.id,
      orderCode: o.orderCode,
      orderStatus: o.status,
      status: o.fulfillmentStatus,
      fulfillmentStatus: o.fulfillmentStatus,
      subtotalAmount: o.subtotalAmount,
      shippingFee: o.shippingFee,
      totalAmount: o.totalAmount,
      notes: o.vendorNotes,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
      order: {
        id: o.id,
        orderCode: o.orderCode,
        status: o.status,
        createdAt: o.createdAt,
        totalAmount: o.totalAmount,
        notes: o.notes,
        payment: o.payment,
        statusHistory: o.statusHistory,
      },
      details: o.details,
      receiverName: 'Khách hàng MIVA (Bảo mật)',
      receiverPhone: '09******** (Bảo mật sàn)',
      shippingAddress:
        'Kho vận nội bộ MIVA điều phối - Bưu tá tiếp nhận tại kho shop',
      shipment: maskShipmentForVendor(primaryShipment),
    };
  });
}

async function resolveOrderListScope(
  prisma: PrismaService,
  query: GetOrdersPaginationDto,
  user?: UserInfo,
) {
  const { employeeId } = query;
  const needViewerEmp = user?.role === 'employee';
  const needTargetEmp =
    Boolean(employeeId && employeeId !== 'all') &&
    typeof prisma.extended.employee?.findUnique === 'function';

  const [emp, targetEmp] = await Promise.all([
    needViewerEmp
      ? prisma.extended.employee.findUnique({
          where: { id: user.userID },
          select: { id: true, department: true, assignedOrderScope: true },
        })
      : Promise.resolve(null),
    needTargetEmp
      ? needViewerEmp && employeeId === user.userID
        ? Promise.resolve(undefined)
        : prisma.extended.employee.findUnique({
            where: { id: employeeId! },
            select: { id: true, department: true, assignedOrderScope: true },
          })
      : Promise.resolve(null),
  ]);

  const resolvedTargetEmp = targetEmp === undefined ? emp : targetEmp;
  const baseWhere: Prisma.OrderWhereInput = {};
  let isCourierUser = false;

  if (needViewerEmp) {
    if (emp) {
      if (isShippingDept(emp.department)) {
        isCourierUser = true;
        baseWhere.shipments = { some: { carrierId: emp.id } };
      } else {
        baseWhere.assignedEmployeeId = emp.id;
      }
    } else {
      isCourierUser = true;
      baseWhere.shipments = { some: { carrierId: user.userID } };
    }
  }

  return { baseWhere, isCourierUser, needViewerEmp, resolvedTargetEmp };
}

function buildOrderListWhere(
  baseWhere: Prisma.OrderWhereInput,
  query: GetOrdersPaginationDto,
  needViewerEmp: boolean,
  resolvedTargetEmp: { department: string | null } | null,
): Prisma.OrderWhereInput {
  const {
    search,
    status,
    employeeId,
    paymentMethod,
    fromDate,
    toDate,
    minTotal,
    maxTotal,
    hasDiscount,
  } = query;
  const conditions: Prisma.OrderWhereInput[] = [baseWhere];

  if (status && status !== 'all') {
    conditions.push({ status: status as OrderStatus });
  }
  if (paymentMethod && paymentMethod !== 'all') {
    conditions.push({
      payment: { is: { method: paymentMethod as 'cod' | 'momo' } },
    });
  }
  if (fromDate || toDate) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (fromDate) {
      const parsedFrom = new Date(fromDate);
      if (!Number.isNaN(parsedFrom.getTime())) createdAt.gte = parsedFrom;
    }
    if (toDate) {
      const parsedTo = new Date(toDate);
      if (!Number.isNaN(parsedTo.getTime())) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(toDate.trim())) {
          parsedTo.setHours(23, 59, 59, 999);
        }
        createdAt.lte = parsedTo;
      }
    }
    if (createdAt.gte || createdAt.lte) {
      conditions.push({ createdAt });
    }
  }
  const minVal =
    minTotal !== undefined && minTotal !== '' ? Number(minTotal) : NaN;
  const maxVal =
    maxTotal !== undefined && maxTotal !== '' ? Number(maxTotal) : NaN;
  if (Number.isFinite(minVal) || Number.isFinite(maxVal)) {
    conditions.push({
      totalAmount: {
        ...(Number.isFinite(minVal) ? { gte: minVal } : {}),
        ...(Number.isFinite(maxVal) ? { lte: maxVal } : {}),
      },
    });
  }
  if (hasDiscount === true || hasDiscount === 'true') {
    conditions.push({ discountAmount: { gt: 0 } });
  }
  if (search && search.trim()) {
    const q = search.trim().replace(/^#/, '');
    conditions.push({
      OR: [
        { orderCode: { contains: q, mode: 'insensitive' } },
        { receiverName: { contains: q, mode: 'insensitive' } },
        { receiverPhone: { contains: q, mode: 'insensitive' } },
        {
          details: {
            some: { productName: { contains: q, mode: 'insensitive' } },
          },
        },
      ],
    });
  }
  if (!needViewerEmp && employeeId && employeeId !== 'all') {
    const isTargetCourier =
      resolvedTargetEmp && isShippingDept(resolvedTargetEmp.department);
    conditions.push(
      isTargetCourier
        ? { shipments: { some: { carrierId: employeeId } } }
        : { assignedEmployeeId: employeeId },
    );
  }

  return conditions.length === 1 ? conditions[0] : { AND: conditions };
}

async function loadOrderStatusCounts(
  prisma: PrismaService,
  baseWhere: Prisma.OrderWhereInput,
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {
    all: 0,
    pending: 0,
    confirmed: 0,
    processing: 0,
    shipping: 0,
    completed: 0,
    cancelled: 0,
  };
  if (typeof prisma.extended.order.groupBy === 'function') {
    const grouped = await prisma.extended.order.groupBy({
      by: ['status'],
      where: baseWhere,
      _count: { _all: true },
    });
    for (const row of grouped) {
      const c = Number(row._count?._all ?? 0);
      counts[row.status] = c;
      counts.all += c;
    }
    return counts;
  }

  const statuses = [
    OrderStatus.pending,
    OrderStatus.confirmed,
    OrderStatus.processing,
    OrderStatus.shipping,
    OrderStatus.completed,
    OrderStatus.cancelled,
  ];
  const [countAll, ...perStatus] = await Promise.all([
    prisma.extended.order.count({ where: baseWhere }),
    ...statuses.map((s) =>
      prisma.extended.order.count({
        where: { AND: [baseWhere, { status: s }] },
      }),
    ),
  ]);
  counts.all = countAll;
  statuses.forEach((s, i) => {
    counts[s] = perStatus[i];
  });
  return counts;
}

export async function listAllOrders(
  prisma: PrismaService,
  query: GetOrdersPaginationDto,
  user?: UserInfo,
) {
  const sortDir: 'asc' | 'desc' = query.sortOrder === 'asc' ? 'asc' : 'desc';
  const shouldGroupByBatch =
    query.groupByBatch === true || query.groupByBatch === 'true';
  const { page, itemPerPage, skip } = normalizePagination({
    page: query.page,
    itemPerPage: query.itemPerPage,
  });

  const { baseWhere, isCourierUser, needViewerEmp, resolvedTargetEmp } =
    await resolveOrderListScope(prisma, query, user);
  const where = buildOrderListWhere(
    baseWhere,
    query,
    needViewerEmp,
    resolvedTargetEmp,
  );

  if (shouldGroupByBatch) {
    const [countsByStatus, headers] = await Promise.all([
      loadOrderStatusCounts(prisma, baseWhere),
      prisma.extended.order.findMany({
        where,
        select: {
          id: true,
          batchCode: true,
          clientId: true,
          receiverName: true,
          receiverPhone: true,
          shippingAddress: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: sortDir }, { id: sortDir }],
      }),
    ]);
    const batches = groupOrdersByBatchHeaders(headers);
    const targetOrderIds = batches
      .slice(skip, skip + itemPerPage)
      .flatMap((b) => b.orderIds);

    const rawList = targetOrderIds.length
      ? await prisma.extended.order.findMany({
          where: { id: { in: targetOrderIds } },
          include: orderListInclude,
          orderBy: [{ createdAt: sortDir }, { id: sortDir }],
        })
      : [];

    const list =
      isCourierUser && user?.userID
        ? rawList.map((o) => sanitizeOrderForCourier(o, user.userID))
        : rawList;

    return {
      ...formatPaginatedList(list, batches.length, { page, itemPerPage }),
      rawTotalItems: headers.length,
      countsByStatus,
    };
  }

  const [countsByStatus, totalItems, rawList] = await Promise.all([
    loadOrderStatusCounts(prisma, baseWhere),
    prisma.extended.order.count({ where }),
    prisma.extended.order.findMany({
      where,
      include: orderListInclude,
      orderBy: [{ createdAt: sortDir }, { id: sortDir }],
      skip,
      take: itemPerPage,
    }),
  ]);

  const list =
    isCourierUser && user?.userID
      ? rawList.map((o) => sanitizeOrderForCourier(o, user.userID))
      : rawList;

  return {
    ...formatPaginatedList(list, totalItems, { page, itemPerPage }),
    countsByStatus,
  };
}

export async function assertCanViewOrder(
  prisma: PrismaService,
  order: SanitizableOrder,
  user: UserInfo,
  prefetchedEmp?: {
    department: string | null;
    assignedOrderScope: string;
  } | null,
) {
  if (user.role === 'admin' || order.clientId === user.userID) return;

  if (user.role === 'employee') {
    const emp =
      prefetchedEmp !== undefined
        ? prefetchedEmp
        : await prisma.extended.employee.findUnique({
            where: { id: user.userID },
            select: { department: true, assignedOrderScope: true },
          });

    if (emp && isShippingDept(emp.department)) {
      const hasMyShipment = (order.shipments || []).some(
        (s) => s.carrierId === user.userID,
      );
      if (hasMyShipment) return;
      throw new ForbiddenException(
        'Bưu tá chỉ được xem và quản lý đơn hàng được phân công cho mình',
      );
    }

    if (order.assignedEmployeeId === user.userID) return;

    if (emp?.department?.includes(DEPARTMENT_KEYWORDS.EXCEPTION)) {
      const assignedInHistory = (order.statusHistory || []).some(
        (h) =>
          h.employeeId === user.userID &&
          typeof h.note === 'string' &&
          (h.note.startsWith('[Chuyển Ban Xử lý Sự cố]') ||
            h.note.startsWith('[Sự cố vận đơn]') ||
            h.note.startsWith('[Chỉ định Xử lý Sự cố]')),
      );
      if (assignedInHistory) return;
    }

    throw new ForbiddenException(
      'Bạn chỉ được xem và xử lý đơn hàng được phân công cho mình',
    );
  }

  const vendorIds = new Set(
    (order.details || []).map(
      (item) => item.productVariant?.productColor?.product?.vendorId,
    ),
  );
  if (user.role !== 'vendor' || !vendorIds.has(user.userID)) {
    throw new ForbiddenException('Bạn không có quyền xem đơn hàng này');
  }
}

export async function getOrderById(
  prisma: PrismaService,
  id: string,
  user: UserInfo,
  prefetchedEmployee?: {
    id?: string;
    fullName?: string;
    employeeCode?: string;
    department: string | null;
    permissions?: Prisma.JsonValue | null;
    assignedOrderScope: string;
  } | null,
) {
  const needEmpLookup =
    user.role === 'employee' && prefetchedEmployee === undefined;
  const [order, resolvedEmp] = await Promise.all([
    prisma.extended.order.findUnique({
      where: { id },
      include: orderInclude,
    }),
    needEmpLookup
      ? prisma.extended.employee.findUnique({
          where: { id: user.userID },
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            department: true,
            assignedOrderScope: true,
          },
        })
      : Promise.resolve(prefetchedEmployee ?? null),
  ]);
  if (!order) throw new NotFoundException('Đơn hàng không tồn tại');

  await assertCanViewOrder(prisma, order, user, resolvedEmp);

  if (user.role === 'vendor') {
    return sanitizeOrderForVendor(order, user.userID);
  }
  if (
    user.role === 'employee' &&
    resolvedEmp &&
    resolvedEmp.assignedOrderScope !== 'all_orders' &&
    isShippingDept(resolvedEmp.department)
  ) {
    return sanitizeOrderForCourier(order, user.userID);
  }
  return order;
}
