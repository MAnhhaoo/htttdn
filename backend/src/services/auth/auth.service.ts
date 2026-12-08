import jwt, { type SignOptions } from 'jsonwebtoken';
import { PrismaService } from '../../config/database.config';
import { getEnv } from '../../config/env.config';
import { JWTToken, TokenKeys } from '../../config/jwt.config';
import { UnauthorizedException } from '../../errors/http.error';
import { AccountDirectoryModel } from '../../models/account-directory.model';
import type { TokenPayload } from '../../types/auth.types';
import {
  ACCOUNT_ROLES,
  AccountRole,
  assertEmailAvailable,
  findAccountsByEmail,
} from '../../utils/account-email.util';
import { StringUtilService } from '../../utils/string.util';
import {
  SUBSCRIPTION_PLAN_FEES,
  assertVendorApproved,
  normalizeSubscriptionPlan,
} from '../../utils/vendor-approval.util';
import type { SignInDto, SignUpDto } from '../../validators/auth.validator';
import { AdminsService } from '../admins/admins.service';
import { ClientsService } from '../clients/clients.service';
import { VendorsService } from '../vendors/vendors.service';

export type { TokenPayload };

export interface JwtAdapter {
  signAsync(
    payload: Record<string, unknown>,
    options?: SignOptions,
  ): Promise<string>;
  verifyAsync<T extends object = Record<string, unknown>>(
    token: string,
  ): Promise<T>;
}

// Adapter bọc thư viện jsonwebtoken theo giao diện bất đồng bộ cho AuthService
export class ExpressJwtAdapter implements JwtAdapter {
  constructor(private readonly secretResolver: () => string) {}

  // Ký tạo chuỗi JWT từ payload và secret hiện tại
  // eslint-disable-next-line @typescript-eslint/require-await
  async signAsync(
    payload: Record<string, unknown>,
    options?: SignOptions,
  ): Promise<string> {
    // Trả về chuỗi JWT đã được ký
    return jwt.sign(payload, this.secretResolver(), options);
  }

  // Giải mã và xác thực tính hợp lệ của chuỗi JWT
  // eslint-disable-next-line @typescript-eslint/require-await
  async verifyAsync<T extends object = Record<string, unknown>>(
    token: string,
  ): Promise<T> {
    // Trả về payload đã giải mã nếu token hợp lệ
    return jwt.verify(token, this.secretResolver()) as T;
  }
}

export class AuthService {
  private readonly fallbackDirectory: AccountDirectoryModel;
  private readonly jwtAdapter: JwtAdapter;

  constructor(
    private readonly adminsService: AdminsService,
    private readonly clientsService: ClientsService,
    private readonly vendorsService: VendorsService,
    private readonly stringUtilService: StringUtilService,
    jwtAdapter: JwtAdapter | undefined,
    private readonly prisma: PrismaService,
    private readonly accountDirectory?: AccountDirectoryModel,
  ) {
    this.fallbackDirectory = new AccountDirectoryModel(this.prisma);
    this.jwtAdapter =
      jwtAdapter ??
      new ExpressJwtAdapter(
        () => process.env.JWT_SECRET || getEnv().JWT_SECRET,
      );
  }

  private get directory(): AccountDirectoryModel {
    return this.accountDirectory ?? this.fallbackDirectory;
  }

  // Ký và cấp cặp JWT gồm accessToken (ngắn hạn) và refreshToken (dài hạn)
  async createToken(payload: TokenPayload) {
    const accessToken = await this.jwtAdapter.signAsync(
      { ...payload, tokenType: 'access' },
      { expiresIn: JWTToken.ACCESS_TOKEN_EXPIRE_IN },
    );

    const refreshToken = await this.jwtAdapter.signAsync(
      { ...payload, tokenType: 'refresh' },
      { expiresIn: JWTToken.REFRESH_TOKEN_EXPIRE_IN },
    );

    // Trả về object chứa cặp { accessToken, refreshToken }
    return {
      [TokenKeys.ACCESS_TOKEN_KEY]: accessToken,
      [TokenKeys.REFRESH_TOKEN_KEY]: refreshToken,
    };
  }

  // Giải mã và kiểm tra tính hợp lệ của JWT (đảm bảo đúng loại access hoặc refresh)
  async verifyToken(
    token: string,
    tokenType: 'access' | 'refresh' = 'access',
  ): Promise<TokenPayload> {
    try {
      const payload = await this.jwtAdapter.verifyAsync<
        TokenPayload & { tokenType: string }
      >(token);
      if (payload.tokenType !== tokenType || !payload.userID) {
        throw new UnauthorizedException();
      }
      // Trả về dữ liệu người dùng giải mã từ JWT (userID, email, role, ...)
      return payload;
    } catch {
      throw new UnauthorizedException('Token không hợp lệ hoặc đã hết hạn');
    }
  }

  // Đăng ký tài khoản Khách hàng mới
  async signUp(signUpDto: SignUpDto) {
    // Trả về thông tin khách hàng vừa tạo (không cấp cookie đăng nhập ngay)
    return this.registerClient(signUpDto);
  }

  // Đăng ký tài khoản Nhà bán hàng (Vendor) mới ở trạng thái chờ duyệt
  async signUpVendor(signUpDto: SignUpDto) {
    // Trả về thông tin gian hàng vừa đăng ký kèm role: 'vendor'
    return this.registerVendor(signUpDto);
  }

  // Xử lý tạo bản ghi Client: kiểm tra trùng email toàn hệ thống, mã hóa mật khẩu bằng bcrypt
  private async registerClient(signUpDto: SignUpDto) {
    const {
      email,
      password,
      storeName: _sn,
      taxId: _tax,
      subscriptionPlan: _sp,
      businessType: _bt,
      dateOfBirth,
      gender,
      ...otherInformation
    } = signUpDto;
    // Kiểm tra email chưa tồn tại ở bất kỳ bảng tài khoản nào (Client/Vendor/Admin/Employee)
    await assertEmailAvailable(this.prisma.extended, email);
    const passwordHashed = await this.stringUtilService.hash(password);
    const parsedDob =
      typeof dateOfBirth === 'string' && dateOfBirth.trim()
        ? new Date(`${dateOfBirth.slice(0, 10)}T00:00:00.000Z`)
        : null;

    const userCreated = await this.clientsService.createClient({
      ...otherInformation,
      ...(parsedDob ? { dateOfBirth: parsedDob } : {}),
      ...(gender ? { gender } : {}),
      email,
      password: passwordHashed,
    });

    const { password: _password, ...userResponse } =
      userCreated as typeof userCreated & { password?: string };
    // Trả về thông tin khách hàng vừa tạo sau khi loại bỏ trường password
    return userResponse;
  }

  // Xử lý tạo bản ghi Vendor: gán gói đăng ký, phí dịch vụ và đặt approvalStatus = 'pending_approval'
  private async registerVendor(signUpDto: SignUpDto) {
    const {
      email,
      password,
      address,
      storeName: rawStoreName,
      subscriptionPlan: rawPlan,
      businessType: _bt,
      dateOfBirth: _dob,
      gender: _gender,
      ...otherInformation
    } = signUpDto;
    await assertEmailAvailable(this.prisma.extended, email);
    const passwordHashed = await this.stringUtilService.hash(password);
    const storeName = rawStoreName || otherInformation.fullName;
    const plan = normalizeSubscriptionPlan(rawPlan);
    const fee = SUBSCRIPTION_PLAN_FEES[plan];

    const userCreated = await this.vendorsService.createVendor({
      ...otherInformation,
      ...(typeof address === 'string' && address.trim()
        ? { address: address.trim() }
        : {}),
      storeName,
      subscriptionPlan: plan,
      subscriptionFee: fee,
      approvalStatus: 'pending_approval',
      email,
      password: passwordHashed,
    });

    const { password: _password, ...userResponse } =
      userCreated as typeof userCreated & { password?: string };
    // Trả về thông tin vendor vừa tạo (đã bỏ password) kèm role: 'vendor'
    return {
      ...userResponse,
      role: 'vendor',
    };
  }

  // Xác thực đăng nhập đa vai trò (4 bảng), so khớp mật khẩu bcrypt, kiểm tra duyệt vendor và cấp JWT
  async signIn(signInDto: SignInDto, appRole?: string) {
    const { email, password } = signInDto;

    const preferred = ACCOUNT_ROLES.includes(appRole as AccountRole)
      ? (appRole as AccountRole)
      : undefined;
    // Các cổng nội bộ (vendor, admin, employee) chỉ cho phép đúng vai trò tương ứng đăng nhập
    const strictPortalRoles: readonly AccountRole[] = [
      'vendor',
      'admin',
      'employee',
    ];
    const candidates = (await findAccountsByEmail(this.prisma.extended, email))
      .filter(
        ({ role }) =>
          !preferred ||
          !strictPortalRoles.includes(preferred) ||
          role === preferred,
      )
      .filter(({ user }) => user.status === 'active' && !user.deletedAt)
      .sort(
        (a, b) => Number(b.role === preferred) - Number(a.role === preferred),
      );

    type CandidateAccount = (typeof candidates)[number]['user'];
    let matchedUser: CandidateAccount | null = null;
    let role: AccountRole = 'client';
    // So khớp mật khẩu người dùng nhập với mật khẩu đã băm trong DB
    for (const candidate of candidates) {
      if (
        await this.stringUtilService.compare(password, candidate.user.password)
      ) {
        matchedUser = candidate.user;
        role = candidate.role;
        break;
      }
    }

    if (!matchedUser) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    // Chặn đăng nhập nếu gian hàng Vendor vẫn đang chờ duyệt hoặc đã bị từ chối
    if (role === 'vendor') assertVendorApproved(matchedUser.approvalStatus);

    const tokens = await this.createToken({
      userID: matchedUser.id,
      userEmail: matchedUser.email,
      fullName: matchedUser.fullName,
      phone: matchedUser.phone || null,
      address: matchedUser.address || null,
      role,
    });

    // Trả về { data: { accessToken, refreshToken } } cho controller gắn vào cookie
    return { data: tokens };
  }

  // Cấp lại cặp token mới dựa trên refreshToken hợp lệ và trạng thái tài khoản còn hoạt động
  async refreshToken(refreshToken?: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Không tìm thấy refresh token');
    }
    const payload = await this.verifyToken(refreshToken, 'refresh');

    // Truy vấn lại DB để đảm bảo tài khoản chưa bị khóa hoặc xóa sau lần đăng nhập trước
    const user = await this.directory.getAccountAuthSummary(
      payload.userID,
      payload.role,
    );

    if (!user || user.status !== 'active' || user.deletedAt) {
      throw new UnauthorizedException('Tài khoản không còn hoạt động');
    }

    if (payload.role === 'vendor') assertVendorApproved(user.approvalStatus);

    const tokens = await this.createToken({
      userID: user.id,
      userEmail: user.email,
      fullName: user.fullName,
      phone: user.phone || null,
      address: null,
      role: payload.role,
    });

    // Trả về { data: { accessToken, refreshToken } } mới
    return { data: tokens };
  }

  // Lấy thông tin hồ sơ chi tiết mới nhất của tài khoản đang đăng nhập (cho API GET /api/auth/me)
  async getMe(userInfo: { userID: string; role: string }) {
    const profile = await this.directory.getAccountAuthSummary(
      userInfo.userID,
      userInfo.role,
    );
    if (profile) {
      // Trả về dữ liệu gộp giữa payload JWT và hồ sơ chi tiết trong DB
      return { data: { ...userInfo, ...profile } };
    }
    // Trả về dữ liệu cơ bản từ JWT nếu không tìm thấy hồ sơ bổ sung
    return { data: userInfo };
  }
}
