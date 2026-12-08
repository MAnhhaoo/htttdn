import type { Response } from 'express';
import { NotificationsService } from '../services/notifications/notifications.service';
import type { AppRequest } from '../types/auth.types';
import type { GetNotificationsQueryDto } from '../validators/notification.validator';

export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  list = async (req: AppRequest, res: Response) => {
    const result = await this.notificationsService.list(
      req.user!,
      req.validatedQuery as GetNotificationsQueryDto,
    );
    res.status(200).json(result);
  };

  unreadCount = async (req: AppRequest, res: Response) => {
    const result = await this.notificationsService.unreadCount(req.user!);
    res.status(200).json(result);
  };

  markAllRead = async (req: AppRequest, res: Response) => {
    const result = await this.notificationsService.markAllRead(req.user!);
    res.status(200).json(result);
  };

  markRead = async (req: AppRequest, res: Response) => {
    const result = await this.notificationsService.markRead(
      String(req.params.id),
      req.user!,
    );
    res.status(200).json(result);
  };
}
