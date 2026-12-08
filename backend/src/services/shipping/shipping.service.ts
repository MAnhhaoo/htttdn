import { ForbiddenException, NotFoundException } from '../../errors/http.error';
import { Prisma, ShipmentStatus } from '@prisma/client';
import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import {
  CARRIER_SUMMARY_SELECT,
  PRODUCT_VARIANT_SUMMARY_SELECT,
  VENDOR_SUMMARY_SELECT,
} from '../../models/prisma-selects.model';
import {
  formatPaginatedList,
  normalizePagination,
} from '../../utils/pagination.util';
import { NotificationsService } from '../notifications/notifications.service';
import {
  ACTIVE_SHIPMENT_STATUSES,
  isShippingDept,
} from '../orders/order-assignment.helper';
import { OrdersService } from '../orders/orders.service';
import { RealtimeService } from '../../realtime/realtime.service';
import {
  AssignCarrierDto,
  GetShipmentsQueryDto,
  UpdateShipmentStatusDto,
} from '../../validators/shipping.validator';
import {
  assignShipmentCarrier,
  randomAssignAllShipments,
  randomAssignShipmentCarrier,
} from './shipping-assignment.helper';
import {
  assertShipmentAssigned,
  executeUpdateShipmentStatus,
  type ShippingDeps,
} from './shipping-status.helper';export class ShippingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly orders: OrdersService,
    private readonly notifications?: NotificationsService,
  ) {}

  private get deps(): ShippingDeps {
    return {
      prisma: this.prisma,
      realtime: this.realtime,
      orders: this.orders,
      notifications: this.notifications,
    };
  }

  async listShipments(query: GetShipmentsQueryDto, user?: UserInfo) {
    const { q, status, carrierId } = query;
    const { page, itemPerPage, skip } = normalizePagination({
      page: query.page,
      itemPerPage: query.itemPerPage,
    });

    const andConditions: Prisma.ShipmentWhereInput[] = [];

    if (user?.role === 'employee') {
      const emp = await this.prisma.extended.employee.findUnique({
        where: { id: user.userID },
        select: { id: true, department: true, assignedOrderScope: true },
      });

      if (!emp) {
        throw new ForbiddenException('Không tìm thấy thông tin nhân viên');
      }
      if (!isShippingDept(emp.department)) {
        throw new ForbiddenException(
          'Chỉ nhân viên thuộc Phòng Vận chuyển & Giao nhận (Bưu tá) mới quản lý phần giao hàng',
        );
      }

      andConditions.push({ carrierId: emp.id });
    } else if (carrierId) {
      andConditions.push({ carrierId });
    }

    if (q) {
      andConditions.push({
        OR: [
          { trackingNumber: { contains: q, mode: 'insensitive' } },
          { receiverName: { contains: q, mode: 'insensitive' } },
          { receiverPhone: { contains: q, mode: 'insensitive' } },
          { order: { orderCode: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    const baseWhere: Prisma.ShipmentWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};

    const where: Prisma.ShipmentWhereInput = {
      ...baseWhere,
      ...(status ? { status } : {}),
    };

    const [groupedByStatus, list] = await Promise.all([
      this.prisma.extended.shipment.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
      }),
      this.prisma.extended.shipment.findMany({
        where,
        skip,
        take: itemPerPage,
        orderBy: { createdAt: 'desc' },
        include: {
          carrier: { select: CARRIER_SUMMARY_SELECT },
          order: {
            select: {
              id: true,
              orderCode: true,
              status: true,
              fulfillmentStatus: true,
              totalAmount: true,
              createdAt: true,
              vendorId: true,
              vendor: {
                select: { id: true, storeName: true, fullName: true },
              },
            },
          },
          events: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
    ]);

    const statusCountMap = new Map<ShipmentStatus, number>();
    let countTotal = 0;
    for (const row of groupedByStatus) {
      const c = Number(row._count?._all ?? 0);
      statusCountMap.set(row.status, c);
      countTotal += c;
    }

    const countPending = statusCountMap.get(ShipmentStatus.pending) ?? 0;
    const countInTransit = ACTIVE_SHIPMENT_STATUSES.reduce(
      (sum, st) => sum + (statusCountMap.get(st) ?? 0),
      0,
    );
    const countDelivered = statusCountMap.get(ShipmentStatus.delivered) ?? 0;
    const totalItems = status ? (statusCountMap.get(status) ?? 0) : countTotal;

    return {
      ...formatPaginatedList(list, totalItems, { page, itemPerPage }),
      summary: {
        pending: countPending,
        inTransit: countInTransit,
        delivered: countDelivered,
        total: countTotal,
      },
    };
  }

  async getShipmentById(id: string, user?: UserInfo) {
    const shipment = await this.prisma.extended.shipment.findUnique({
      where: { id },
      include: {
        carrier: { select: CARRIER_SUMMARY_SELECT },
        order: {
          include: {
            vendor: { select: VENDOR_SUMMARY_SELECT },
            payment: true,
            statusHistory: true,
            details: {
              include: {
                productVariant: { select: PRODUCT_VARIANT_SUMMARY_SELECT },
              },
            },
          },
        },
        events: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!shipment) {
      throw new NotFoundException('Không tìm thấy vận đơn');
    }
    await assertShipmentAssigned(this.prisma, shipment, user);

    return shipment;
  }

  updateShipmentStatus(
    id: string,
    dto: UpdateShipmentStatusDto,
    user: UserInfo,
  ) {
    return executeUpdateShipmentStatus(this.deps, id, dto, user);
  }

  assignCarrier(id: string, dto: AssignCarrierDto, user: UserInfo) {
    return assignShipmentCarrier(this.deps, id, dto, user);
  }

  randomAssignCarrier(id: string, user: UserInfo) {
    return randomAssignShipmentCarrier(this.deps, id, user);
  }

  randomAssignAll(user: UserInfo) {
    return randomAssignAllShipments(this.deps, user);
  }
}
