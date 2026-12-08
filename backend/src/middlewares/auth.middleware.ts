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

export function extractAccessToken(request: AppRequest): string | undefined {
  const [type, bearerToken] = request.headers.authorization?.split(' ') ?? [];

  if (type === 'Bearer' && bearerToken) {
    return bearerToken;
  }

  const suffix = resolveAppRoleSuffix(request.headers['x-app-role']);
  const cookieKey = `${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`;

  return request.cookies?.[cookieKey];
}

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

      const payload = await authService.verifyToken(token);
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
      next(error);
    }
  };
}
