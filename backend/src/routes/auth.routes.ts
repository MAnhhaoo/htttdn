import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { validateBody } from '../middlewares/validate.middleware';
import { SignInSchema, SignUpSchema } from '../validators/auth.validator';
import type { RouteGuards } from './route-guards.type';

// Khai báo các tuyến đường API xác thực (/api/auth): đăng ký, đăng nhập, làm mới token, đăng xuất, xem hồ sơ
export function createAuthRoutes(
  controller: AuthController,
  guards: RouteGuards,
): Router {
  const router = Router();

  // POST /api/auth/sign-up — Đăng ký tài khoản khách hàng (public)
  router.post('/sign-up', validateBody(SignUpSchema), controller.signUp);
  // POST /api/auth/sign-up/vendor — Đăng ký mở gian hàng nhà bán hàng chờ duyệt (public)
  router.post(
    '/sign-up/vendor',
    validateBody(SignUpSchema),
    controller.signUpVendor,
  );
  // POST /api/auth/sign-in — Đăng nhập và cấp cặp cookie accessToken/refreshToken (public)
  router.post('/sign-in', validateBody(SignInSchema), controller.signIn);
  // POST /api/auth/refresh-token — Dùng refreshToken cookie để cấp lại cặp token mới
  router.post('/refresh-token', controller.refreshToken);
  // POST /api/auth/sign-out — Xóa cookie phiên đăng nhập hiện tại
  router.post('/sign-out', controller.signOut);
  // GET /api/auth/me — Lấy thông tin tài khoản đang đăng nhập (yêu cầu đã xác thực)
  router.get(
    '/me',
    guards.requireAuth,
    guards.requireActionAccess(),
    controller.me,
  );

  // Trả về Express Router của module xác thực
  return router;
}
