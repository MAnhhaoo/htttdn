import type { Response } from 'express';
import { NotificationsService } from '../services/notifications/notifications.service';
import type { AppRequest } from '../types/auth.types';
import type { GetNotificationsQueryDto } from '../validators/notification.validator';

export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  // Lấy danh sách thông báo của tài khoản đang đăng nhập (có phân trang và lọc chưa đọc)
  list = async (req: AppRequest, res: Response) => {
    const result = await this.notificationsService.list(
      req.user!,
      req.validatedQuery as GetNotificationsQueryDto,
    );
    // Trả về mã 200 kèm danh sách thông báo phân trang
    res.status(200).json(result);
  };

  // Đếm tổng số thông báo chưa đọc để hiển thị chấm đỏ trên chuông thông báo
  unreadCount = async (req: AppRequest, res: Response) => {
    const result = await this.notificationsService.unreadCount(req.user!);
    // Trả về mã 200 kèm { unreadCount }
    res.status(200).json(result);
  };

  // Đánh dấu toàn bộ thông báo của người dùng hiện tại là đã đọc
  markAllRead = async (req: AppRequest, res: Response) => {
    const result = await this.notificationsService.markAllRead(req.user!);
    // Trả về mã 200 kèm số lượng thông báo đã được cập nhật
    res.status(200).json(result);
  };

  // Đánh dấu một thông báo cụ thể theo ID là đã đọc
  markRead = async (req: AppRequest, res: Response) => {
    const result = await this.notificationsService.markRead(
      String(req.params.id),
      req.user!,
    );
    // Trả về mã 200 kèm thông báo đã đánh dấu đọc
    res.status(200).json(result);
  };
}
