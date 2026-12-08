import type { NextFunction, Response } from 'express';
import { TokenKeys, resolveAppRoleSuffix } from '../config/jwt.config';
import { UnauthorizedException } from '../errors/http.error';
import type { AppRequest, TokenPayload } from '../types/auth.types';

export interface TokenVerifier {
  verifyToken(
    token: string,
    tokenType?: 'access' | 'refresh',
  ): Promise<TokenPayload>;
}

// Trích xuất JWT access token từ header Authorization (Bearer) hoặc từ cookie theo vai trò cổng (x-app-role)
export function extractAccessToken(request: AppRequest): string | undefined {
  const [type, bearerToken] = request.headers.authorization?.split(' ') ?? [];

  // Ưu tiên lấy token từ Authorization: Bearer <token> nếu có
  if (type === 'Bearer' && bearerToken) {
    // Trả về chuỗi Bearer token
    return bearerToken;
  }

  // Nếu không có header Bearer, tìm cookie tương ứng với cổng gọi lên (VD: accessToken_admin, accessToken_client)
  const suffix = resolveAppRoleSuffix(request.headers['x-app-role']);
  const cookieKey = `${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`;

  // Trả về token đọc được trong cookie (hoặc undefined nếu chưa đăng nhập)
  return request.cookies?.[cookieKey];
}

// Tạo middleware kiểm tra đăng nhập: giải mã JWT và gắn thông tin người dùng vào req.user
export function createRequireAuth(authService: TokenVerifier) {
  return async function requireAuth(
    req: AppRequest,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const token = extractAccessToken(req);
      if (!token) {
        throw new UnauthorizedException('Không tìm thấy access token');
      }

      // Xác thực chữ ký và hạn dùng của access token
      const payload = await authService.verifyToken(token);
      // Lưu thông tin tài khoản đã giải mã vào req.user để controller/RBAC phía sau sử dụng
      req.user = {
        userID: payload.userID,
        userEmail: payload.userEmail,
        fullName: payload.fullName,
        phone: payload.phone,
        address: payload.address,
        role: payload.role,
      };
      next();
    } catch (error) {
      // Đẩy lỗi 401 sang middleware xử lý lỗi tập trung
      next(error);
    }
  };
}
