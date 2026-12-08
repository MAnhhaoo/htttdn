import type { Response } from 'express';
import ms from 'ms';
import {
  COOKIE_CONFIG_DEFAULT,
  CookiesToken,
  TokenKeys,
  resolveAppRoleSuffix,
} from '../config/jwt.config';
import { AuthService } from '../services/auth/auth.service';
import type { AppRequest } from '../types/auth.types';
import type { SignInDto, SignUpDto } from '../validators/auth.validator';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Xử lý đăng ký tài khoản khách hàng mới
  signUp = async (req: AppRequest, res: Response) => {
    const result = await this.authService.signUp(req.body as SignUpDto);
    // Trả về mã 201 kèm thông tin khách hàng vừa tạo (không gồm password)
    res.status(201).json(result);
  };

  // Xử lý đăng ký tài khoản gian hàng (vendor) ở trạng thái chờ admin duyệt
  signUpVendor = async (req: AppRequest, res: Response) => {
    const user = await this.authService.signUpVendor(req.body as SignUpDto);
    // Trả về mã 201 kèm thông báo và hồ sơ vendor vừa đăng ký
    res.status(201).json({
      message: 'Đăng ký gian hàng thành công',
      user,
    });
  };

  // Xử lý đăng nhập: xác thực mật khẩu, tạo JWT và gắn vào HTTP-only cookie theo từng cổng
  signIn = async (req: AppRequest, res: Response) => {
    // Tách hậu tố vai trò từ header x-app-role (VD: _admin, _vendor, _client, _employee)
    const suffix = resolveAppRoleSuffix(req.headers['x-app-role']);
    const appRole = suffix ? suffix.slice(1) : undefined;
    const result = await this.authService.signIn(
      req.body as SignInDto,
      appRole,
    );

    const accessKey = `${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`;
    const refreshKey = `${TokenKeys.REFRESH_TOKEN_KEY}${suffix}`;

    // Lưu accessToken và refreshToken vào cookie riêng biệt cho từng cổng giao diện
    res.cookie(accessKey, result.data.accessToken, {
      ...COOKIE_CONFIG_DEFAULT,
      maxAge: ms(CookiesToken.ACCESS_TOKEN_EXPIRE_IN),
    });

    res.cookie(refreshKey, result.data.refreshToken, {
      ...COOKIE_CONFIG_DEFAULT,
      maxAge: ms(CookiesToken.REFRESH_TOKEN_EXPIRE_IN),
    });

    // Trả về mã 201 kèm { data: { accessToken, refreshToken } }
    res.status(201).json(result);
  };

  // Xử lý làm mới phiên đăng nhập từ refreshToken lưu trong cookie
  refreshToken = async (req: AppRequest, res: Response) => {
    const suffix = resolveAppRoleSuffix(req.headers['x-app-role']);
    const accessKey = `${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`;
    const refreshKey = `${TokenKeys.REFRESH_TOKEN_KEY}${suffix}`;

    // Đọc refreshToken từ cookie theo đúng cổng gọi lên
    const refreshToken = req.cookies?.[refreshKey];
    const result = await this.authService.refreshToken(refreshToken);

    // Ghi đè cặp cookie accessToken/refreshToken mới
    res.cookie(accessKey, result.data.accessToken, {
      ...COOKIE_CONFIG_DEFAULT,
      maxAge: ms(CookiesToken.ACCESS_TOKEN_EXPIRE_IN),
    });

    res.cookie(refreshKey, result.data.refreshToken, {
      ...COOKIE_CONFIG_DEFAULT,
      maxAge: ms(CookiesToken.REFRESH_TOKEN_EXPIRE_IN),
    });

    // Trả về mã 201 kèm cặp token mới
    res.status(201).json(result);
  };

  // Xử lý đăng xuất: xóa cookie phiên đăng nhập của cổng tương ứng
  signOut = (req: AppRequest, res: Response) => {
    const suffix = resolveAppRoleSuffix(req.headers['x-app-role']);
    const accessKey = `${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`;
    const refreshKey = `${TokenKeys.REFRESH_TOKEN_KEY}${suffix}`;

    res.clearCookie(accessKey, COOKIE_CONFIG_DEFAULT);
    res.clearCookie(refreshKey, COOKIE_CONFIG_DEFAULT);

    // Trả về mã 201 kèm thông báo đăng xuất thành công
    res.status(201).json({
      message: 'Đăng xuất thành công',
    });
  };

  // Lấy thông tin hồ sơ chi tiết của tài khoản đang đăng nhập từ req.user
  me = async (req: AppRequest, res: Response) => {
    const result = await this.authService.getMe(req.user!);
    // Trả về mã 200 kèm { data: thông tin tài khoản hiện tại }
    res.status(200).json(result);
  };
}
