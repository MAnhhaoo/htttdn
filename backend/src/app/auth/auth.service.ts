import { Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { AccountDirectoryService } from '../../common/account/account-directory.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  ACCOUNT_ROLES,
  AccountRole,
  assertEmailAvailable,
  findAccountsByEmail,
} from '../../common/utils/account-email/account-email.util';
import { StringUtilService } from '../../common/utils/string-util/string-util.service';
import {
  SUBSCRIPTION_PLAN_FEES,
  assertVendorApproved,
  normalizeSubscriptionPlan,
} from '../../common/utils/vendor-approval/vendor-approval.util';
import { AdminsService } from '../admins/admins.service';
import { ClientsService } from '../clients/clients.service';
import { VendorsService } from '../vendors/vendors.service';
import { JWTToken, TokenKeys } from './consts/jwt.const';
import { SignInDto, SignUpDto } from './dto/sign.dto';

export type TokenPayload = {
  userID: string;
  userEmail: string;
  fullName: string;
  phone: string | null;
  address: string | null;
  role: 'admin' | 'client' | 'vendor' | 'employee';
};

@Injectable()
export class AuthService {
  private readonly fallbackDirectory: AccountDirectoryService;

  constructor(
    private readonly adminsService: AdminsService,
    private readonly clientsService: ClientsService,
    private readonly vendorsService: VendorsService,
    private readonly stringUtilService: StringUtilService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    @Optional() private readonly accountDirectory?: AccountDirectoryService,
  ) {
    this.fallbackDirectory = new AccountDirectoryService(this.prisma);
  }

  private get directory(): AccountDirectoryService {
    return this.accountDirectory ?? this.fallbackDirectory;
  }

  async createToken(payload: TokenPayload) {
    const accessToken = await this.jwtService.signAsync(
      { ...payload, tokenType: 'access' },
      { expiresIn: JWTToken.ACCESS_TOKEN_EXPIRE_IN },
    );

    const refreshToken = await this.jwtService.signAsync(
      { ...payload, tokenType: 'refresh' },
      { expiresIn: JWTToken.REFRESH_TOKEN_EXPIRE_IN },
    );

    return {
      [TokenKeys.ACCESS_TOKEN_KEY]: accessToken,
      [TokenKeys.REFRESH_TOKEN_KEY]: refreshToken,
    };
  }

  async verifyToken(
    token: string,
    tokenType: 'access' | 'refresh' = 'access',
  ): Promise<TokenPayload> {
    try {
      const payload = await this.jwtService.verifyAsync<
        TokenPayload & { tokenType: string }
      >(token);
      if (payload.tokenType !== tokenType || !payload.userID) {
        throw new UnauthorizedException();
      }
      return payload;
    } catch {
      throw new UnauthorizedException('Token không hợp lệ hoặc đã hết hạn');
    }
  }

  async signUp(signUpDto: SignUpDto) {
    return this.registerClient(signUpDto);
  }

  async signUpVendor(signUpDto: SignUpDto) {
    return this.registerVendor(signUpDto);
  }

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
    return userResponse;
  }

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
      commissionRate: 8.0,
      subscriptionPlan: plan,
      subscriptionFee: fee,
      approvalStatus: 'pending_approval',
      email,
      password: passwordHashed,
    });

    const { password: _password, ...userResponse } =
      userCreated as typeof userCreated & { password?: string };
    return {
      ...userResponse,
      role: 'vendor',
    };
  }

  async signIn(signInDto: SignInDto, appRole?: string) {
    const { email, password } = signInDto;

    const preferred = ACCOUNT_ROLES.includes(appRole as AccountRole)
      ? (appRole as AccountRole)
      : undefined;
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

    if (role === 'vendor') assertVendorApproved(matchedUser.approvalStatus);

    const tokens = await this.createToken({
      userID: matchedUser.id,
      userEmail: matchedUser.email,
      fullName: matchedUser.fullName,
      phone: matchedUser.phone || null,
      address: matchedUser.address || null,
      role,
    });

    return { data: tokens };
  }

  async refreshToken(refreshToken?: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Không tìm thấy refresh token');
    }
    const payload = await this.verifyToken(refreshToken, 'refresh');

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

    return { data: tokens };
  }

  async getMe(userInfo: { userID: string; role: string }) {
    const profile = await this.directory.getAccountAuthSummary(
      userInfo.userID,
      userInfo.role,
    );
    if (profile) {
      return { data: { ...userInfo, ...profile } };
    }
    return { data: userInfo };
  }
}
