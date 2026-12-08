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

  signUp = async (req: AppRequest, res: Response) => {
    const result = await this.authService.signUp(req.body as SignUpDto);
    res.status(201).json(result);
  };

  signUpVendor = async (req: AppRequest, res: Response) => {
    const user = await this.authService.signUpVendor(req.body as SignUpDto);
    res.status(201).json({
      message: 'Đăng ký gian hàng thành công',
      user,
    });
  };

  signIn = async (req: AppRequest, res: Response) => {
    const suffix = resolveAppRoleSuffix(req.headers['x-app-role']);
    const appRole = suffix ? suffix.slice(1) : undefined;
    const result = await this.authService.signIn(
      req.body as SignInDto,
      appRole,
    );

    const accessKey = `${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`;
    const refreshKey = `${TokenKeys.REFRESH_TOKEN_KEY}${suffix}`;

    res.cookie(accessKey, result.data.accessToken, {
      ...COOKIE_CONFIG_DEFAULT,
      maxAge: ms(CookiesToken.ACCESS_TOKEN_EXPIRE_IN),
    });

    res.cookie(refreshKey, result.data.refreshToken, {
      ...COOKIE_CONFIG_DEFAULT,
      maxAge: ms(CookiesToken.REFRESH_TOKEN_EXPIRE_IN),
    });

    res.status(201).json(result);
  };

  refreshToken = async (req: AppRequest, res: Response) => {
    const suffix = resolveAppRoleSuffix(req.headers['x-app-role']);
    const accessKey = `${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`;
    const refreshKey = `${TokenKeys.REFRESH_TOKEN_KEY}${suffix}`;

    const refreshToken = req.cookies?.[refreshKey];
    const result = await this.authService.refreshToken(refreshToken);

    res.cookie(accessKey, result.data.accessToken, {
      ...COOKIE_CONFIG_DEFAULT,
      maxAge: ms(CookiesToken.ACCESS_TOKEN_EXPIRE_IN),
    });

    res.cookie(refreshKey, result.data.refreshToken, {
      ...COOKIE_CONFIG_DEFAULT,
      maxAge: ms(CookiesToken.REFRESH_TOKEN_EXPIRE_IN),
    });

    res.status(201).json(result);
  };

  signOut = (req: AppRequest, res: Response) => {
    const suffix = resolveAppRoleSuffix(req.headers['x-app-role']);
    const accessKey = `${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`;
    const refreshKey = `${TokenKeys.REFRESH_TOKEN_KEY}${suffix}`;

    res.clearCookie(accessKey, COOKIE_CONFIG_DEFAULT);
    res.clearCookie(refreshKey, COOKIE_CONFIG_DEFAULT);

    res.status(201).json({
      message: 'Đăng xuất thành công',
    });
  };

  me = async (req: AppRequest, res: Response) => {
    const result = await this.authService.getMe(req.user!);
    res.status(200).json(result);
  };
}
