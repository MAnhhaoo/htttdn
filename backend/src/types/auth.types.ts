import type { Request } from 'express';

export type UserRole = 'admin' | 'client' | 'vendor' | 'employee';

export type TokenPayload = {
  userID: string;
  userEmail: string;
  fullName: string;
  phone: string | null;
  address: string | null;
  role: UserRole;
};

export interface UserInfo {
  userID: string;
  userEmail: string;
  fullName: string;
  phone: string | null;
  avatar?: string | null;
  gender?: string | null;
  address: string | null;
  role: UserRole;
}

export interface AppRequest extends Request {
  user?: UserInfo;
  validatedQuery?: unknown;
  cookies: Record<string, string>;
}
