import type { NextFunction, Response } from 'express';
import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '../errors/http.error';
import { AccountDirectoryModel } from '../models/account-directory.model';
import type { AppRequest, UserRole } from '../types/auth.types';
import { assertVendorApproved } from '../utils/vendor-approval.util';

export enum Actions {
  MANAGE = 'manage',
  CREATE = 'create',
  READ = 'read',
  UPDATE = 'update',
  DELETE = 'delete',
}

export const ROLE_ACTION: Record<UserRole, Actions[]> = {
  admin: [Actions.MANAGE],
  employee: [Actions.READ, Actions.UPDATE],
  vendor: [Actions.CREATE, Actions.READ, Actions.DELETE, Actions.UPDATE],
  client: [Actions.READ],
};

const HTTP_METHOD_ACTION: Record<string, Actions> = {
  GET: Actions.READ,
  POST: Actions.CREATE,
  PUT: Actions.UPDATE,
  PATCH: Actions.UPDATE,
  DELETE: Actions.DELETE,
};

// Tạo bộ middleware phân quyền (RBAC) kiểm tra vai trò và trạng thái hoạt động của tài khoản trong DB
export function createRbacMiddleware(accountDirectory: AccountDirectoryModel) {
  // Middleware kiểm tra người dùng có thuộc danh sách vai trò được phép gọi API hay không
  function requireRoles(...requiredRoles: UserRole[]) {
    return async function rbacRoleGuard(
      req: AppRequest,
      _res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        const authenticatedUser = req.user;
        if (!authenticatedUser?.userID) {
          throw new UnauthorizedException('Bạn chưa đăng nhập');
        }

        // Truy vấn lại DB để đảm bảo tài khoản chưa bị khóa hoặc xóa mềm
        const { user: currentUser, role } =
          await accountDirectory.resolveAccountForGuard(
            authenticatedUser.userID,
            authenticatedUser.role,
          );

        if (
          !currentUser ||
          currentUser.status !== 'active' ||
          currentUser.deletedAt
        ) {
          throw new UnauthorizedException('Tài khoản không còn hoạt động');
        }

        // Cập nhật vai trò chuẩn và kiểm tra có khớp danh sách quyền yêu cầu không
        authenticatedUser.role = role;
        if (!requiredRoles.includes(role)) {
          throw new ForbiddenException(
            'Bạn không có quyền thực hiện chức năng này',
          );
        }

        // Nếu là vendor thì bắt buộc gian hàng phải đã được admin phê duyệt
        if (role === 'vendor') {
          assertVendorApproved(currentUser.approvalStatus);
        }

        next();
      } catch (error) {
        next(error);
      }
    };
  }

  // Middleware kiểm tra quyền mặc định theo HTTP Method (GET=READ, POST=CREATE, PATCH=UPDATE, DELETE=DELETE)
  function requireActionAccess() {
    return async function rbacActionGuard(
      req: AppRequest,
      _res: Response,
      next: NextFunction,
    ): Promise<void> {
      try {
        const authenticatedUser = req.user;
        if (!authenticatedUser?.userID) {
          throw new UnauthorizedException('Bạn chưa đăng nhập');
        }

        // Ánh xạ phương thức HTTP sang hành động tương ứng trong ROLE_ACTION
        const action = HTTP_METHOD_ACTION[req.method.toUpperCase()];
        if (!action) {
          throw new BadRequestException(
            `Action for HTTP method "${req.method}" is not defined`,
          );
        }

        const { user, role } = await accountDirectory.resolveAccountForGuard(
          authenticatedUser.userID,
          authenticatedUser.role,
        );

        if (!user || user.status !== 'active' || user.deletedAt) {
          throw new ForbiddenException(
            'Bạn không có quyền thực hiện hành động này',
          );
        }

        if (role === 'vendor') {
          assertVendorApproved(user.approvalStatus);
        }

        authenticatedUser.role = role;
        const allowedActions = ROLE_ACTION[role] ?? [];
        const canAccess =
          allowedActions.includes(Actions.MANAGE) ||
          allowedActions.includes(action);

        if (!canAccess) {
          throw new ForbiddenException(
            'Bạn không có quyền thực hiện hành động này',
          );
        }

        next();
      } catch (error) {
        next(error);
      }
    };
  }

  // Trả về 2 hàm middleware phân quyền để gắn vào các router
  return { requireRoles, requireActionAccess };
}
