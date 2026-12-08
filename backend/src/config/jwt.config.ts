import type { CookieOptions } from 'express';

export enum JWTEnvs {
  JWT_SECRET = 'JWT_SECRET',
}

export enum JWTToken {
  ACCESS_TOKEN_EXPIRE_IN = '6h',
  REFRESH_TOKEN_EXPIRE_IN = '1d',
}

export enum TokenKeys {
  ACCESS_TOKEN_KEY = 'accessToken',
  REFRESH_TOKEN_KEY = 'refreshToken',
}

export enum CookiesToken {
  ACCESS_TOKEN_EXPIRE_IN = JWTToken.ACCESS_TOKEN_EXPIRE_IN,
  REFRESH_TOKEN_EXPIRE_IN = JWTToken.REFRESH_TOKEN_EXPIRE_IN,
}

export const VALID_APP_ROLES = new Set([
  'client',
  'vendor',
  'admin',
  'employee',
]);

export const COOKIE_CONFIG_DEFAULT: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
};

export function resolveAppRoleSuffix(rawRole?: string | string[]): string {
  const value = Array.isArray(rawRole) ? rawRole[0] : rawRole;
  const normalized =
    typeof value === 'string' ? value.trim().toLowerCase() : '';
  return VALID_APP_ROLES.has(normalized) ? `_${normalized}` : '';
}
