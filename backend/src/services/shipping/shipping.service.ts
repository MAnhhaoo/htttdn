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
} from './shipping-status.helper';

// Service quản lý vận đơn và giao hàng (truy vấn vận đơn, phân công bưu tá và cập nhật hành trình giao)
export class ShippingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly orders: OrdersService,
    private readonly notifications?: NotificationsService,
  ) {}

  // Gom các service phụ thuộc dùng chung cho các helper vận đơn
  private get deps(): ShippingDeps {
    // Trả về object chứa prisma, realtime, orders và notifications
    return {
      prisma: this.prisma,
      realtime: this.realtime,
      orders: this.orders,
      notifications: this.notifications,
    };
  }

  // Lấy danh sách vận đơn có phân trang, thống kê nhanh theo trạng thái và giới hạn phạm vi nếu là bưu tá
  async listShipments(query: GetShipmentsQueryDto, user?: UserInfo) {
    const { q, status, carrierId } = query;
    const { page, itemPerPage, skip } = normalizePagination({
      page: query.page,
      itemPerPage: query.itemPerPage,
    });

    const andConditions: Prisma.ShipmentWhereInput[] = [];

    // Nếu là nhân viên thì bắt buộc phải thuộc Phòng Vận chuyển & chỉ thấy vận đơn giao cho mình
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

    // Lọc tìm kiếm theo mã vận đơn, tên/SĐT người nhận hoặc mã đơn hàng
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

    // Truy vấn song song thống kê đếm theo trạng thái và danh sách vận đơn trang hiện tại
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
                select: { id: true, storeName: true, fullName: true, email: true },
              },
            },
          },
          events: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
    ]);

    // Tổng hợp số lượng từng nhóm trạng thái (chờ xử lý, đang giao, đã giao, tổng cộng)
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

    // Trả về danh sách vận đơn phân trang kèm bảng tóm tắt số lượng theo trạng thái (summary)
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

  // Lấy chi tiết đầy đủ một vận đơn kèm đơn hàng liên quan và lịch sử hành trình giao hàng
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
    // Kiểm tra quyền xem vận đơn (bưu tá chỉ xem được vận đơn được giao cho mình)
    await assertShipmentAssigned(this.prisma, shipment, user);

    // Trả về chi tiết đầy đủ của vận đơn
    return shipment;
  }

  // Cập nhật trạng thái vận đơn (lấy hàng, luân chuyển, giao thành công/thất bại, hoàn hàng) và đồng bộ đơn hàng
  updateShipmentStatus(
    id: string,
    dto: UpdateShipmentStatusDto,
    user: UserInfo,
  ) {
    // Trả về bản ghi vận đơn sau khi đã cập nhật trạng thái và ghi nhận sự kiện hành trình mới
    return executeUpdateShipmentStatus(this.deps, id, dto, user);
  }

  // Phân công thủ công một bưu tá cụ thể phụ trách vận đơn
  assignCarrier(id: string, dto: AssignCarrierDto, user: UserInfo) {
    // Trả về vận đơn sau khi đã gắn bưu tá giao hàng
    return assignShipmentCarrier(this.deps, id, dto, user);
  }

  // Tự động chọn và phân công bưu tá ít tải nhất cho một vận đơn
  randomAssignCarrier(id: string, user: UserInfo) {
    // Trả về kết quả phân công bưu tá tự động cho vận đơn
    return randomAssignShipmentCarrier(this.deps, id, user);
  }

  // Tự động phân công hàng loạt toàn bộ các vận đơn đang chờ bưu tá
  randomAssignAll(user: UserInfo) {
    // Trả về báo cáo tổng hợp số vận đơn đã được phân công bưu tá
    return randomAssignAllShipments(this.deps, user);
  }
}
