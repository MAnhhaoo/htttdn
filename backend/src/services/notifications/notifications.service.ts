import { AppLogger as Logger } from '../../config/logger.config';
import { NotFoundException } from '../../errors/http.error';
import { NotificationType, Prisma } from '@prisma/client';
import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import {
  formatPaginatedList,
  normalizePagination,
} from '../../utils/pagination.util';
import { GetNotificationsQueryDto } from '../../validators/notification.validator';
import { RealtimeService } from '../../realtime/realtime.service';

export interface OrderNotificationInput {
  clientId?: string | null;
  vendorId?: string | null;
  employeeId?: string | null;
  adminId?: string | null;
  title: string;
  content: string;
  data?: Record<string, unknown>;
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  processing: 'Đang chuẩn bị hàng',
  shipping: 'Đang giao hàng',
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy',
};

export const VENDOR_ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  processing: 'Đang đóng gói',
  ready_for_pickup: 'Sẵn sàng lấy hàng',
  shipping: 'Đang giao hàng',
  delivered: 'Đã giao hàng',
  cancelled: 'Đã hủy',
};

export const SHIPMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ tiếp nhận',
  assigned: 'Đã phân công bưu tá',
  picking_up: 'Đang lấy hàng tại shop',
  in_transit: 'Đang luân chuyển',
  out_for_delivery: 'Đang giao đến khách',
  delivered: 'Giao hàng thành công',
  failed: 'Giao hàng thất bại',
  returned: 'Hoàn hàng về kho',
};
// Service quản lý thông báo (tạo thông báo đơn hàng, đọc danh sách, đếm chưa đọc và đánh dấu đã đọc)
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  // Tạo điều kiện lọc Prisma tương ứng với cột khóa ngoại theo vai trò của người dùng
  private getTargetWhere(user: UserInfo) {
    if (user.role === 'admin') return { adminId: user.userID };
    if (user.role === 'vendor') return { vendorId: user.userID };
    if (user.role === 'employee') return { employeeId: user.userID };
    // Trả về điều kiện lọc theo clientId cho khách hàng
    return { clientId: user.userID };
  }

  // Phát sự kiện realtime cập nhật chuông thông báo cho đúng người nhận
  private emitUpdatedToRecipient(user: UserInfo, payload: unknown) {
    this.realtime.emitToUser(user.userID, 'notification:updated', payload);
    if (user.role === 'vendor') {
      this.realtime.emitToVendor(user.userID, 'notification:updated', payload);
    }
  }

  /**
   * Lưu hàng loạt thông báo cập nhật đơn hàng / vận đơn vào DB và đẩy realtime tới chuông của từng người nhận.
   * Lỗi thông báo không bao giờ làm gián đoạn giao dịch chính của đơn hàng.
   */
  async notifyOrderUpdates(items: OrderNotificationInput[]) {
    const validItems = items.filter(
      (item) =>
        Boolean(item.title) &&
        Boolean(
          item.clientId || item.vendorId || item.employeeId || item.adminId,
        ),
    );
    if (!validItems.length) return;

    try {
      await this.prisma.extended.notification.createMany({
        data: validItems.map((item) => ({
          ...(item.clientId ? { clientId: item.clientId } : {}),
          ...(item.vendorId ? { vendorId: item.vendorId } : {}),
          ...(item.employeeId ? { employeeId: item.employeeId } : {}),
          ...(item.adminId ? { adminId: item.adminId } : {}),
          type: NotificationType.order_update,
          title: item.title.slice(0, 255),
          content: item.content,
          data: (item.data || {}) as Prisma.InputJsonValue,
        })),
      });

      const notifiedUsers = new Set<string>();
      const notifiedVendors = new Set<string>();
      let shouldEmitAdmins = false;

      for (const item of validItems) {
        const payload = {
          type: NotificationType.order_update,
          title: item.title,
          ...(item.data || {}),
        };
        if (item.clientId && !notifiedUsers.has(item.clientId)) {
          notifiedUsers.add(item.clientId);
          this.realtime.emitToUser(
            item.clientId,
            'notification:created',
            payload,
          );
        }
        if (item.employeeId && !notifiedUsers.has(item.employeeId)) {
          notifiedUsers.add(item.employeeId);
          this.realtime.emitToUser(
            item.employeeId,
            'notification:created',
            payload,
          );
        }
        if (item.vendorId && !notifiedVendors.has(item.vendorId)) {
          notifiedVendors.add(item.vendorId);
          this.realtime.emitToVendor(
            item.vendorId,
            'notification:created',
            payload,
          );
          this.realtime.emitToUser(
            item.vendorId,
            'notification:created',
            payload,
          );
        }
        if (item.adminId) {
          shouldEmitAdmins = true;
          if (!notifiedUsers.has(item.adminId)) {
            notifiedUsers.add(item.adminId);
            this.realtime.emitToUser(
              item.adminId,
              'notification:created',
              payload,
            );
          }
        }
      }

      if (shouldEmitAdmins) {
        this.realtime.emitToAdmins('notification:created', {
          type: NotificationType.order_update,
        });
      }
    } catch (error) {
      this.logger.warn(
        `Không thể ghi hoặc gửi thông báo đơn hàng: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  // Lấy danh sách thông báo của người dùng hiện tại có phân trang và lọc theo trạng thái chưa đọc
  async list(user: UserInfo, query: GetNotificationsQueryDto) {
    const { page, itemPerPage, skip } = normalizePagination({
      page: query.page,
      itemPerPage: query.itemPerPage,
      defaultItemPerPage: 20,
    });
    const { unreadOnly } = query;
    const targetWhere = this.getTargetWhere(user);
    const where = { ...targetWhere, ...(unreadOnly ? { isRead: false } : {}) };

    // Đếm tổng và lấy trang thông báo mới nhất kèm dữ liệu khảo sát (nếu có)
    const [totalItems, list] = await Promise.all([
      this.prisma.extended.notification.count({ where }),
      this.prisma.extended.notification.findMany({
        where,
        skip,
        take: itemPerPage,
        orderBy: { createdAt: 'desc' },
        include: {
          survey: {
            select: {
              id: true,
              title: true,
              description: true,
              imageUrl: true,
              status: true,
              scope: true,
              admin: { select: { fullName: true } },
              vendor: { select: { storeName: true, fullName: true } },
            },
          },
          response: {
            select: {
              id: true,
              status: true,
              submittedAt: true,
              expiresAt: true,
            },
          },
        },
      }),
    ]);

    // Trả về danh sách thông báo đã phân trang cùng metadata trang
    return formatPaginatedList(list, totalItems, { page, itemPerPage });
  }

  // Đếm số lượng thông báo chưa đọc của người dùng hiện tại
  async unreadCount(user: UserInfo) {
    const targetWhere = this.getTargetWhere(user);
    // Trả về object chứa tổng số thông báo chưa đọc { count }
    return {
      count: await this.prisma.extended.notification.count({
        where: { ...targetWhere, isRead: false },
      }),
    };
  }

  // Đánh dấu một thông báo cụ thể là đã đọc và đồng bộ realtime
  async markRead(id: string, user: UserInfo) {
    const targetWhere = this.getTargetWhere(user);
    const changed = await this.prisma.extended.notification.updateMany({
      where: { id, ...targetWhere },
      data: { isRead: true, readAt: new Date() },
    });
    if (!changed.count) {
      throw new NotFoundException('Thông báo không tồn tại');
    }
    const notification =
      await this.prisma.extended.notification.findUniqueOrThrow({
        where: { id },
      });
    this.emitUpdatedToRecipient(user, { id });
    // Trả về bản ghi thông báo đã được cập nhật trạng thái đã đọc
    return notification;
  }

  // Đánh dấu toàn bộ thông báo chưa đọc của người dùng là đã đọc
  async markAllRead(user: UserInfo) {
    const targetWhere = this.getTargetWhere(user);
    const now = new Date();
    const result = await this.prisma.extended.notification.updateMany({
      where: { ...targetWhere, isRead: false },
      data: { isRead: true, readAt: now },
    });
    if (result.count)
      this.emitUpdatedToRecipient(user, {
        updatedCount: result.count,
      });
    // Trả về số lượng thông báo vừa đánh dấu đọc và mốc thời gian đọc
    return { updatedCount: result.count, readAt: now };
  }
}
