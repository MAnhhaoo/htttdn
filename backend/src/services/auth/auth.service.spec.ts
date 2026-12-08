import { ForbiddenException, UnauthorizedException } from '../../errors/http.error';
import { AuthService } from './auth.service';
import { createRbacMiddleware } from '../../middlewares/rbac.middleware';
import { AccountDirectoryModel } from '../../models/account-directory.model';

describe('Vendor approval before login', () => {
  const account = {
    id: 'vendor-id',
    email: 'vendor@example.com',
    password: 'hashed',
    fullName: 'Vendor',
    status: 'active',
    deletedAt: null,
    approvalStatus: 'approved',
  };
  const credentials = { email: account.email, password: 'password' };
  let service: AuthService;
  let db: any;
  let vendors: any;
  let jwt: any;
  let strings: any;

  beforeEach(() => {
    db = Object.fromEntries(
      ['admin', 'client', 'vendor', 'employee'].map((role) => [
        role,
        {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(null),
        },
      ]),
    );
    db.extended = db;
    vendors = {
      createVendor: jest.fn((data) =>
        Promise.resolve({ id: 'new-vendor', ...data }),
      ),
      getVendor: jest.fn().mockResolvedValue(account),
    };
    jwt = {
      signAsync: jest.fn().mockResolvedValue('token'),
      verifyAsync: jest.fn(),
    };
    strings = {
      compare: jest.fn().mockResolvedValue(true),
      hash: jest.fn().mockResolvedValue('hashed'),
    };
    service = new AuthService({} as any, {} as any, vendors, strings, jwt, db);
  });

  it('registers new vendors as pending without issuing tokens', async () => {
    const result = await service.signUpVendor({
      ...credentials,
      fullName: 'New Vendor',
    });
    expect(vendors.createVendor).toHaveBeenCalledWith(
      expect.objectContaining({ approvalStatus: 'pending_approval' }),
    );
    expect(result.approvalStatus).toBe('pending_approval');
    expect(result).not.toHaveProperty('password');
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('allows an existing approved vendor to log in', async () => {
    db.vendor.findFirst.mockResolvedValue(account);
    await expect(service.signIn(credentials, 'vendor')).resolves.toHaveProperty(
      'data.accessToken',
      'token',
    );
  });

  it.each(['pending_approval', 'rejected'])(
    'does not issue tokens for a %s vendor',
    async (approvalStatus) => {
      db.vendor.findFirst.mockResolvedValue({ ...account, approvalStatus });
      await expect(
        service.signIn(credentials, 'vendor'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(jwt.signAsync).not.toHaveBeenCalled();
    },
  );

  it('allows login once admin approves a pending vendor', async () => {
    const pending = { ...account, approvalStatus: 'pending_approval' };
    db.vendor.findFirst.mockResolvedValue(pending);
    await expect(service.signIn(credentials, 'vendor')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    pending.approvalStatus = 'approved';
    await expect(service.signIn(credentials, 'vendor')).resolves.toHaveProperty(
      'data.accessToken',
    );
  });

  it('checks the password before reporting approval status', async () => {
    db.vendor.findFirst.mockResolvedValue({
      ...account,
      approvalStatus: 'pending_approval',
    });
    strings.compare.mockResolvedValue(false);
    await expect(service.signIn(credentials, 'vendor')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('does not sign a customer into the vendor portal', async () => {
    db.client.findFirst.mockResolvedValue(account);
    await expect(service.signIn(credentials, 'vendor')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('does not refresh tokens for a pending vendor', async () => {
    jwt.verifyAsync.mockResolvedValue({
      userID: account.id,
      role: 'vendor',
      tokenType: 'refresh',
    });
    db.vendor.findUnique.mockResolvedValue({
      ...account,
      approvalStatus: 'pending_approval',
    });
    await expect(service.refreshToken('old-token')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
    expect(vendors.getVendor).not.toHaveBeenCalled();
  });

  it('blocks a pending vendor with an old session from reading protected pages', async () => {
    db.vendor.findUnique.mockResolvedValue({
      ...account,
      approvalStatus: 'pending_approval',
    });
    const { requireActionAccess } = createRbacMiddleware(
      new AccountDirectoryModel(db),
    );
    const guard = requireActionAccess();
    const next = jest.fn();
    await guard(
      { method: 'GET', user: { userID: account.id } } as any,
      {} as any,
      next,
    );
    expect(next).toHaveBeenCalledWith(expect.any(ForbiddenException));
  });
});
