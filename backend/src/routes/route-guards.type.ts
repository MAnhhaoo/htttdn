import type { RequestHandler } from 'express';
import type { UserRole } from '../types/auth.types';

export interface RouteGuards {
  requireAuth: RequestHandler;
  requireRoles: (...roles: UserRole[]) => RequestHandler;
  requireActionAccess: () => RequestHandler;
}
