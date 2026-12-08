import type { Server as HttpServer } from 'node:http';
import { UserStatus } from '@prisma/client';
import { Server, type Socket } from 'socket.io';
import { PrismaService } from '../config/database.config';
import { TokenKeys } from '../config/jwt.config';
import { AppLogger } from '../config/logger.config';
import { AccountDirectoryModel } from '../models/account-directory.model';
import type { TokenPayload, UserRole } from '../types/auth.types';
import { RealtimeService } from './realtime.service';

export interface RealtimeAuthVerifier {
  verifyToken(
    token: string,
    tokenType?: 'access' | 'refresh',
  ): Promise<TokenPayload>;
}

export class RealtimeGateway {
  private readonly logger = new AppLogger(RealtimeGateway.name);
  private readonly fallbackDirectory: AccountDirectoryModel;

  constructor(
    private readonly authService: RealtimeAuthVerifier,
    private readonly prismaService: PrismaService,
    private readonly realtimeService: RealtimeService,
    private readonly accountDirectory?: AccountDirectoryModel,
  ) {
    this.fallbackDirectory = new AccountDirectoryModel(this.prismaService);
  }

  private get directory(): AccountDirectoryModel {
    return this.accountDirectory ?? this.fallbackDirectory;
  }

  // Gắn Socket.IO server vào HTTP server, cấu hình CORS và mở namespace /realtime
  attach(httpServer: HttpServer): Server {
    const io = new Server(httpServer, {
      cors: {
        origin: (
          origin: string | undefined,
          callback: (error: Error | null, allow?: boolean) => void,
        ) => {
          const allowedOrigins = (process.env.FE_URL ?? '')
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean);
          if (
            !origin ||
            (process.env.NODE_ENV === 'development' &&
              /^http:\/\/localhost:\d+$/.test(origin)) ||
            allowedOrigins.includes(origin)
          ) {
            callback(null, true);
            return;
          }
          callback(new Error('Origin không được phép'));
        },
        credentials: true,
      },
    });

    const namespace = io.of('/realtime');
    this.realtimeService.bind(namespace);
    namespace.on('connection', (socket) => {
      void this.handleConnection(socket);
    });

    // Trả về đối tượng Socket.IO Server để main.ts đóng kết nối khi tắt server
    return io;
  }

  // Xác thực kết nối Socket.IO mới và đưa socket vào đúng các room (catalog, user, vendor, admins, employees)
  async handleConnection(client: Socket) {
    try {
      const authorization = client.handshake.headers.authorization;
      const role = client.handshake.auth?.role;
      // Khách vãng lai (guest) chỉ được tham gia phòng catalog để nhận cập nhật sản phẩm/danh mục
      if (role === 'guest') {
        await client.join('catalog');
        client.emit('realtime:ready', { role: 'guest' });
        return;
      }

      // Đọc cookie theo vai trò để lấy accessToken nếu client không truyền qua auth/header
      const cookies = Object.fromEntries(
        (client.handshake.headers.cookie ?? '').split(';').map((part) => {
          const index = part.indexOf('=');
          return index < 0
            ? ['', '']
            : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
        }),
      );
      const cookieToken =
        typeof role === 'string' &&
        ['client', 'vendor', 'admin', 'employee'].includes(role)
          ? cookies[`${TokenKeys.ACCESS_TOKEN_KEY}_${role}`]
          : undefined;
      const raw = client.handshake.auth?.token || authorization || cookieToken;
      const token =
        typeof raw === 'string' ? raw.replace(/^Bearer\s+/i, '') : '';
      // Xác thực JWT và đối chiếu vai trò
      const payload = await this.authService.verifyToken(token);
      if (role && role !== payload.role) throw new Error('Role mismatch');

      // Kiểm tra lại trạng thái active trong DB trước khi cho vào phòng realtime
      const roleHint = (role || payload.role) as UserRole | undefined;
      const leanSelect = { id: true, status: true, deletedAt: true } as const;
      let user: { id: string; status: string; deletedAt: Date | null } | null =
        null;

      if (roleHint === 'admin') {
        user = await this.prismaService.extended.admin.findUnique({
          where: { id: payload.userID },
          select: leanSelect,
        });
      } else if (roleHint === 'client') {
        user = await this.prismaService.extended.client.findUnique({
          where: { id: payload.userID },
          select: leanSelect,
        });
      } else if (roleHint === 'vendor') {
        user = await this.prismaService.extended.vendor.findUnique({
          where: { id: payload.userID },
          select: leanSelect,
        });
      } else if (roleHint === 'employee') {
        user = await this.prismaService.extended.employee.findUnique({
          where: { id: payload.userID },
          select: leanSelect,
        });
      } else {
        user = (
          await this.directory.resolveAccountForGuard(payload.userID, roleHint)
        ).user;
      }

      if (!user || user.status !== UserStatus.active || user.deletedAt) {
        throw new Error('Inactive user');
      }

      // Gán socket vào các phòng tương ứng với vai trò của người dùng
      client.data.user = payload;
      await client.join(`user:${user.id}`);
      if (payload.role === 'client') await client.join('catalog');
      if (payload.role === 'vendor') {
        await client.join(`vendor:${user.id}`);
        await client.join('vendors');
      }
      if (payload.role === 'admin') await client.join('admins');
      if (payload.role === 'employee') await client.join('employees');
      client.emit('realtime:ready', { userId: user.id, role: payload.role });
    } catch {
      // Từ chối và ngắt kết nối ngay nếu token không hợp lệ hoặc tài khoản bị khóa
      this.logger.warn(`Rejected socket ${client.id}`);
      client.disconnect(true);
    }
  }
}
