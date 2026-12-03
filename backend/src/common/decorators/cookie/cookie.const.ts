import { CookieOptions } from 'express';
import { JWTToken } from '../../../app/auth/consts/jwt.const';

enum CookiesToken {
  ACCESS_TOKEN_EXPIRE_IN = JWTToken.ACCESS_TOKEN_EXPIRE_IN,
  REFRESH_TOKEN_EXPIRE_IN = JWTToken.REFRESH_TOKEN_EXPIRE_IN,
}

const VALID_APP_ROLES = new Set(['client', 'vendor', 'admin', 'employee']);

const COOKIE_CONFIG_DEFAULT: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
};

function resolveAppRoleSuffix(rawRole?: string | string[]): string {
  const value = Array.isArray(rawRole) ? rawRole[0] : rawRole;
  const normalized =
    typeof value === 'string' ? value.trim().toLowerCase() : '';
  return VALID_APP_ROLES.has(normalized) ? `_${normalized}` : '';
}

export {
  CookiesToken,
  COOKIE_CONFIG_DEFAULT,
  VALID_APP_ROLES,
  resolveAppRoleSuffix,
};
