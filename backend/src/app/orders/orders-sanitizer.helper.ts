import { OrderStatus, Prisma } from '@prisma/client';
import type { RealtimeService } from 'src/app/realtime/realtime.service';
import { DEPARTMENT_KEYWORDS, isShippingDept } from './order-assignment.helper';
import {
  getYearMonth,
  uniqueCodeSuffix,
  type CreateShipmentParams,
  type OrderHistoryLike,
  type OrderPermissionFlags,
  type SanitizableOrder,
} from './orders.types';

export async function createShipmentWithInitialEvent(
  db: Prisma.TransactionClient,
  params: CreateShipmentParams,
) {
  const tracking = `SHIP-${params.yearMonth || getYearMonth()}-${uniqueCodeSuffix()}`;
  return db.shipment.create({
    data: {
      trackingNumber: tracking,
      orderId: params.orderId,
      carrierId: params.carrierId,
      carrierType: 'employee',
      status: params.status,
      shippingAddress: params.shippingAddress,
      receiverName: params.receiverName,
      receiverPhone: params.receiverPhone,
      notes: params.notes,
      ...(params.eventDescription
        ? {
            events: {
              create: {
                status: params.status,
                location:
                  params.eventLocation || 'Trung tâm điều phối MIVA Hub',
                description: params.eventDescription,
                actorRole: params.actorRole || 'system',
                ...(params.actorId ? { actorId: params.actorId } : {}),
              },
            },
          }
        : {}),
    },
  });
}

export function maskShipmentForVendor<
  T extends Record<string, unknown> | null | undefined,
>(shipment: T): T {
  if (!shipment) return shipment;
  return {
    ...shipment,
    receiverName: 'Khách hàng MIVA (Bảo mật)',
    receiverPhone: '09******** (Bảo mật sàn MIVA)',
    shippingAddress: 'Địa chỉ người nhận được bảo mật bởi sàn MIVA',
  };
}

export function sanitizeOrderForVendor<T extends SanitizableOrder>(
  order: T,
  vendorId: string,
) {
  const vendorDetails = (order.details || []).filter(
    (d) => d.productVariant?.productColor?.product?.vendorId === vendorId,
  );
  const vendorSubtotal = vendorDetails.reduce(
    (sum, d) => sum + Number(d.price) * d.quantity,
    0,
  );
  const origSubtotal = Number(order.subtotalAmount || 0);
  const origDiscount = Number(order.discountAmount || 0);
  const vendorDiscount =
    origSubtotal > 0
      ? Math.round(origDiscount * (vendorSubtotal / origSubtotal))
      : 0;
  const vendorNetTotal = Math.max(0, vendorSubtotal - vendorDiscount);
  const shipments = Array.isArray(order.shipments)
    ? order.shipments.map((s) => maskShipmentForVendor(s))
    : order.shipments;

  return {
    ...order,
    receiverName: 'Khách hàng MIVA (Bảo mật)',
    receiverPhone: '09******** (Bảo mật sàn MIVA)',
    shippingAddress:
      'Địa chỉ người nhận được bảo mật bởi sàn MIVA - Đơn vị vận chuyển nội bộ MIVA tiếp nhận tại kho Vendor',
    client: {
      id: order.clientId,
      fullName: 'Khách hàng MIVA',
    },
    details: vendorDetails,
    subtotalAmount: vendorSubtotal,
    discountAmount: vendorDiscount,
    totalAmount: vendorNetTotal,
    ...(shipments !== undefined && { shipments }),
  };
}

export function sanitizeOrderForCourier<T extends SanitizableOrder>(
  order: T,
  courierId: string,
) {
  const myShipments = Array.isArray(order.shipments)
    ? order.shipments.filter((s) => s.carrierId === courierId)
    : order.shipments;

  return {
    ...order,
    ...(myShipments !== undefined && { shipments: myShipments }),
  };
}

export function hasEmployeeOrderPerm(
  emp:
    | { department?: string | null; permissions?: Prisma.JsonValue | null }
    | null
    | undefined,
  action: 'confirm' | 'dispatch' | 'exception' | 'reject' | 'shipping',
): boolean {
  if (!emp) return false;
  const dept = emp.department || '';
  const perms =
    emp.permissions && typeof emp.permissions === 'object'
      ? (emp.permissions as OrderPermissionFlags)
      : {};
  if (action === 'confirm') {
    return Boolean(
      dept.includes(DEPARTMENT_KEYWORDS.VENDOR_COORDINATION) ||
      perms.orders?.canConfirmOrder ||
      perms.orders_confirm,
    );
  }
  if (action === 'dispatch') {
    return Boolean(
      dept.includes(DEPARTMENT_KEYWORDS.VENDOR_COORDINATION) ||
      perms.orders?.canTransferToVendor ||
      perms.orders_dispatch,
    );
  }
  if (action === 'exception') {
    return Boolean(
      dept.includes(DEPARTMENT_KEYWORDS.EXCEPTION) ||
      perms.orders?.canHandleExceptions ||
      perms.orders_issue_handle,
    );
  }
  if (action === 'reject') {
    return Boolean(
      dept.includes(DEPARTMENT_KEYWORDS.EXCEPTION) ||
      perms.orders?.canHandleExceptions ||
      perms.orders?.canRejectUnconfirmed ||
      perms.orders_issue_handle ||
      perms.orders_reject,
    );
  }
  return Boolean(
    isShippingDept(dept) ||
    perms.shipping?.canManageShipments ||
    perms.shipping_manage,
  );
}

export function extractCancelRefundRequest(
  statusHistory: OrderHistoryLike[] = [],
) {
  let pendingRequest: {
    type: 'cancel_refund' | 'refund';
    reason: string;
    requestedAt: Date | string | undefined;
  } | null = null;
  let lastDecision: {
    status: 'approved' | 'rejected';
    note: string;
    decidedAt: Date | string | undefined;
  } | null = null;

  const chronological = [...(statusHistory || [])].sort(
    (a, b) =>
      new Date(a?.createdAt || 0).getTime() -
      new Date(b?.createdAt || 0).getTime(),
  );

  for (const h of chronological) {
    const note = h.note || '';
    if (note.startsWith('[YÊU CẦU HỦY & HOÀN TIỀN]')) {
      pendingRequest = {
        type: 'cancel_refund',
        reason: note.replace('[YÊU CẦU HỦY & HOÀN TIỀN]', '').trim(),
        requestedAt: h.createdAt,
      };
      lastDecision = null;
    } else if (note.startsWith('[YÊU CẦU HOÀN TIỀN]')) {
      pendingRequest = {
        type: 'refund',
        reason: note.replace('[YÊU CẦU HOÀN TIỀN]', '').trim(),
        requestedAt: h.createdAt,
      };
      lastDecision = null;
    } else if (
      note.startsWith('[CHẤP NHẬN HỦY & HOÀN TIỀN]') ||
      note.startsWith('[CHẤP NHẬN HOÀN TIỀN]')
    ) {
      lastDecision = {
        status: 'approved',
        note: note
          .replace('[CHẤP NHẬN HỦY & HOÀN TIỀN]', '')
          .replace('[CHẤP NHẬN HOÀN TIỀN]', '')
          .trim(),
        decidedAt: h.createdAt,
      };
      pendingRequest = null;
    } else if (note.startsWith('[TỪ CHỐI YÊU CẦU HOÀN TIỀN]')) {
      lastDecision = {
        status: 'rejected',
        note: note.replace('[TỪ CHỐI YÊU CẦU HOÀN TIỀN]', '').trim(),
        decidedAt: h.createdAt,
      };
      pendingRequest = null;
    }
  }

  if (pendingRequest) return { status: 'pending' as const, ...pendingRequest };
  return lastDecision;
}

export function findHandlingCoordinatorId(
  order: SanitizableOrder | null | undefined,
): string | null {
  if (order?.assignedEmployeeId) {
    const assignedDept = (
      order.assignedEmployee?.department || ''
    ).toLowerCase();
    if (
      !assignedDept ||
      assignedDept.includes('điều phối') ||
      assignedDept.includes('vendor')
    ) {
      return order.assignedEmployeeId;
    }
  }
  const history = [...(order?.statusHistory || [])].sort(
    (a, b) =>
      new Date(b?.createdAt || 0).getTime() -
      new Date(a?.createdAt || 0).getTime(),
  );
  const found = history.find(
    (h) =>
      h.employee &&
      (h.employee.department?.toLowerCase().includes('điều phối') ||
        h.employee.department?.toLowerCase().includes('vendor')),
  );
  return (
    found?.employee?.id ||
    found?.employeeId ||
    order?.assignedEmployeeId ||
    null
  );
}

export function getBatchClientKey(order: {
  clientId?: string | null;
  receiverName?: string | null;
  receiverPhone?: string | null;
}): string {
  return (
    order.clientId || `${order.receiverName || ''}_${order.receiverPhone || ''}`
  );
}

export function getBatchAddressKey(shippingAddress?: string | null): string {
  return (shippingAddress || '').trim().toLowerCase();
}

export function groupOrdersByBatchHeaders<
  T extends {
    id: string;
    batchCode?: string | null;
    clientId?: string | null;
    receiverName?: string | null;
    receiverPhone?: string | null;
    shippingAddress?: string | null;
    createdAt: Date | string;
  },
>(rows: T[]): Array<{ groupId: string; orderIds: string[]; rows: T[] }> {
  const groups: Array<{
    groupId: string;
    batchCode: string | null;
    clientKey: string;
    addressKey: string;
    firstCreatedAtTime: number;
    orderIds: string[];
    rows: T[];
  }> = [];
  const byBatchCode = new Map<string, (typeof groups)[number]>();

  for (const row of rows) {
    const explicitBatch = row.batchCode?.trim() || null;
    const clientKey = getBatchClientKey(row);
    const addressKey = getBatchAddressKey(row.shippingAddress);
    const orderTime = new Date(row.createdAt).getTime();

    if (explicitBatch) {
      const existing = byBatchCode.get(explicitBatch);
      if (existing) {
        existing.orderIds.push(row.id);
        existing.rows.push(row);
      } else {
        const created = {
          groupId: row.id,
          batchCode: explicitBatch,
          clientKey,
          addressKey,
          firstCreatedAtTime: orderTime,
          orderIds: [row.id],
          rows: [row],
        };
        groups.push(created);
        byBatchCode.set(explicitBatch, created);
      }
      continue;
    }

    let matchedGroup: (typeof groups)[number] | undefined;
    for (let i = groups.length - 1; i >= 0; i -= 1) {
      const g = groups[i];
      if (g.batchCode) continue;
      if (Math.abs(g.firstCreatedAtTime - orderTime) > 60 * 1000) break;
      if (g.clientKey === clientKey && g.addressKey === addressKey) {
        matchedGroup = g;
        break;
      }
    }

    if (matchedGroup) {
      matchedGroup.orderIds.push(row.id);
      matchedGroup.rows.push(row);
    } else {
      groups.push({
        groupId: row.id,
        batchCode: null,
        clientKey,
        addressKey,
        firstCreatedAtTime: orderTime,
        orderIds: [row.id],
        rows: [row],
      });
    }
  }

  return groups;
}

export async function findBatchSiblingOrders(
  db: Prisma.TransactionClient,
  order: {
    id: string;
    batchCode?: string | null;
    clientId: string;
    shippingAddress: string | null;
    createdAt: Date;
    status: OrderStatus;
  },
) {
  if (typeof db.order?.findMany !== 'function') return [order];
  const explicitBatch = order.batchCode?.trim() || null;
  if (explicitBatch) {
    const siblings = await db.order.findMany({
      where: { batchCode: explicitBatch },
      select: {
        id: true,
        batchCode: true,
        clientId: true,
        shippingAddress: true,
        createdAt: true,
        status: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    return siblings.length > 0 ? siblings : [order];
  }

  const orderTime = new Date(order.createdAt).getTime();
  const candidates = await db.order.findMany({
    where: {
      clientId: order.clientId,
      createdAt: {
        gte: new Date(orderTime - 60 * 1000),
        lte: new Date(orderTime + 60 * 1000),
      },
    },
    select: {
      id: true,
      batchCode: true,
      clientId: true,
      shippingAddress: true,
      createdAt: true,
      status: true,
    },
    orderBy: { createdAt: 'asc' },
  });
  const targetAddr = getBatchAddressKey(order.shippingAddress);
  const matched = candidates.filter(
    (c) => !c.batchCode && getBatchAddressKey(c.shippingAddress) === targetAddr,
  );
  return matched.length > 0 ? matched : [order];
}

export function emitOrderRealtime(
  realtime: RealtimeService,
  order: {
    id: string;
    orderCode: string;
    clientId: string;
    vendorId?: string | null;
    status: OrderStatus;
    details: Array<{
      productVariant: {
        productColor: { product: { id: string; vendorId: string | null } };
      };
    }>;
  },
  event: string,
) {
  const payload = {
    orderId: order.id,
    orderCode: order.orderCode,
    status: order.status,
  };
  realtime.emitToUser(order.clientId, event, payload);
  realtime.emitToAdmins(event, payload);
  realtime.emitToEmployees(event, payload);
  const vendorIds = new Set<string>();
  if (order.vendorId) vendorIds.add(order.vendorId);
  for (const item of order.details || []) {
    const vid = item.productVariant?.productColor?.product?.vendorId;
    if (vid) vendorIds.add(vid);
  }
  for (const vendorId of vendorIds) {
    realtime.emitToVendor(vendorId, event, payload);
  }
  for (const product of new Map(
    (order.details || [])
      .map((item) => {
        const product = item.productVariant?.productColor?.product;
        return product ? ([product.id, product] as const) : null;
      })
      .filter(
        (
          entry,
        ): entry is readonly [
          string,
          { id: string; vendorId: string | null },
        ] => Boolean(entry),
      ),
  ).values()) {
    if (product.id) {
      realtime.emitProductUpdated(product.id, product.vendorId);
    }
  }
}
