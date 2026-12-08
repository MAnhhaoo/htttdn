import { AppLogger as Logger } from '../../config/logger.config';
import { NotFoundException } from '../../errors/http.error';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../config/database.config';
import { RealtimeService } from '../../realtime/realtime.service';

export interface LegacyEmployeeNotification {
  id: string;
  type: string;
  title: string;
  content: string;
  sender?: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string | Date;
  [key: string]: unknown;
}

export type EmployeePermissionsObject = Record<string, unknown> & {
  notifications?: LegacyEmployeeNotification[];
  schedule?: Record<string, unknown>;
};

export function parseEmployeePermissions(
  raw: Prisma.JsonValue | null | undefined,
): EmployeePermissionsObject {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return { ...(raw as Record<string, unknown>) };
  }
  return {};
}

function getLegacyNotifications(
  perms: EmployeePermissionsObject,
): LegacyEmployeeNotification[] {
  if (!Array.isArray(perms.notifications)) return [];
  return perms.notifications.filter(
    (item): item is LegacyEmployeeNotification =>
      Boolean(item && typeof item === 'object' && 'id' in item),
  );
}

export async function sendEmployeeNotification(
  deps: { prisma: PrismaService; realtime: RealtimeService; logger: Logger },
  adminId: string,
  dto: { employeeId?: string; type?: string; title: string; content: string },
) {
  let senderName = 'Ban Quản Trị MIVA';
  try {
    const admin = await deps.prisma.extended.admin.findUnique({
      where: { id: adminId },
      select: { fullName: true },
    });
    if (admin?.fullName) senderName = admin.fullName;
  } catch (error) {
    deps.logger.warn(
      `Không thể tra cứu tên admin gửi thông báo (${adminId}): ${(error as Error).message}`,
    );
  }

  const newNotif: LegacyEmployeeNotification = {
    id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    type: dto.type || 'info',
    title: dto.title,
    content: dto.content,
    sender: senderName,
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  if (!dto.employeeId || dto.employeeId === 'all') {
    const employees = await deps.prisma.extended.employee.findMany({
      where: { status: 'active' },
      select: { id: true, permissions: true },
    });

    if (employees.length > 0) {
      const updateOps = employees.map((emp) => {
        const perms = parseEmployeePermissions(emp.permissions);
        const updatedNotifs = [
          newNotif,
          ...getLegacyNotifications(perms),
        ].slice(0, 50);

        return deps.prisma.extended.employee.update({
          where: { id: emp.id },
          select: { id: true },
          data: {
            permissions: {
              ...perms,
              notifications: updatedNotifs,
            } as Prisma.InputJsonValue,
          },
        });
      });

      const ext = deps.prisma.extended as unknown as {
        $transaction?: <T>(ops: ReadonlyArray<Promise<T>>) => Promise<T[]>;
      };
      if (typeof ext.$transaction === 'function') {
        await deps.prisma.extended.$transaction(updateOps);
      } else {
        await Promise.all(updateOps);
      }

      for (const emp of employees) {
        deps.realtime.emitToUser(emp.id, 'notification:created', {
          id: newNotif.id,
        });
      }
    }

    return {
      message: `Đã gửi thông báo thành công tới ${employees.length} nhân viên`,
      recipientCount: employees.length,
      notification: newNotif,
    };
  }

  const emp = await deps.prisma.extended.employee.findUnique({
    where: { id: dto.employeeId },
    select: { id: true, fullName: true, permissions: true },
  });

  if (!emp) {
    throw new NotFoundException('Không tìm thấy nhân viên');
  }

  const perms = parseEmployeePermissions(emp.permissions);
  const updatedNotifs = [newNotif, ...getLegacyNotifications(perms)].slice(
    0,
    50,
  );

  await deps.prisma.extended.employee.update({
    where: { id: emp.id },
    select: { id: true },
    data: {
      permissions: {
        ...perms,
        notifications: updatedNotifs,
      } as Prisma.InputJsonValue,
    },
  });
  deps.realtime.emitToUser(emp.id, 'notification:created', { id: newNotif.id });

  return {
    message: `Đã gửi thông báo tới nhân viên ${emp.fullName}`,
    notification: newNotif,
  };
}

export async function getEmployeeNotifications(
  prisma: PrismaService,
  employeeId: string,
) {
  const [emp, dbNotifications] = await Promise.all([
    prisma.extended.employee.findUnique({
      where: { id: employeeId },
      select: { permissions: true },
    }),
    prisma.extended.notification
      .findMany({
        where: { employeeId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      })
      .catch(() => []),
  ]);

  if (!emp) {
    throw new NotFoundException('Không tìm thấy nhân viên');
  }

  const perms = parseEmployeePermissions(emp.permissions);
  const legacyNotifications = getLegacyNotifications(perms);

  const mappedDbNotifications = dbNotifications.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    content: n.content,
    message: n.content,
    data: n.data,
    sender:
      n.type === 'order_update' ? 'Hệ thống Đơn hàng' : 'Ban Quản Trị MIVA',
    isRead: n.isRead,
    readAt: n.readAt,
    createdAt: n.createdAt,
  }));

  const seenIds = new Set<string>();
  const merged = [...mappedDbNotifications, ...legacyNotifications]
    .filter((item) => {
      if (!item?.id || seenIds.has(item.id)) return false;
      seenIds.add(item.id);
      return true;
    })
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime(),
    )
    .slice(0, 60);

  const unreadCount = merged.filter((n) => !n.isRead).length;

  return { list: merged, unreadCount };
}

export async function markEmployeeNotificationRead(
  deps: { prisma: PrismaService; realtime: RealtimeService },
  employeeId: string,
  notifId: string,
) {
  const emp = await deps.prisma.extended.employee.findUnique({
    where: { id: employeeId },
    select: { permissions: true },
  });

  if (!emp) throw new NotFoundException('Không tìm thấy nhân viên');

  const now = new Date();
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      notifId,
    );

  if (isUuid) {
    await deps.prisma.extended.notification
      .updateMany({
        where: { id: notifId, employeeId },
        data: { isRead: true, readAt: now },
      })
      .catch(() => null);
  }

  const perms = parseEmployeePermissions(emp.permissions);
  const notifications = getLegacyNotifications(perms);
  if (notifications.some((n) => n.id === notifId)) {
    const updatedNotifs = notifications.map((n) =>
      n.id === notifId ? { ...n, isRead: true, readAt: now.toISOString() } : n,
    );

    await deps.prisma.extended.employee.update({
      where: { id: employeeId },
      data: {
        permissions: {
          ...perms,
          notifications: updatedNotifs,
        } as Prisma.InputJsonValue,
      },
    });
  }

  deps.realtime.emitToUser(employeeId, 'notification:updated', { id: notifId });
  return { success: true };
}

export async function markAllEmployeeNotificationsRead(
  deps: { prisma: PrismaService; realtime: RealtimeService },
  employeeId: string,
) {
  const emp = await deps.prisma.extended.employee.findUnique({
    where: { id: employeeId },
    select: { permissions: true },
  });

  if (!emp) throw new NotFoundException('Không tìm thấy nhân viên');

  const now = new Date();
  const dbRes = await deps.prisma.extended.notification
    .updateMany({
      where: { employeeId, isRead: false },
      data: { isRead: true, readAt: now },
    })
    .catch(() => ({ count: 0 }));

  const perms = parseEmployeePermissions(emp.permissions);
  const notifications = getLegacyNotifications(perms);
  const updatedNotifs = notifications.map((n) => ({
    ...n,
    isRead: true,
    readAt: now.toISOString(),
  }));

  if (notifications.length > 0) {
    await deps.prisma.extended.employee.update({
      where: { id: employeeId },
      data: {
        permissions: {
          ...perms,
          notifications: updatedNotifs,
        } as Prisma.InputJsonValue,
      },
    });
  }

  const totalUpdated = (dbRes?.count || 0) + updatedNotifs.length;
  deps.realtime.emitToUser(employeeId, 'notification:updated', {
    updatedCount: totalUpdated,
  });

  return { success: true, count: totalUpdated };
}
