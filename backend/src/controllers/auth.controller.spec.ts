import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import request from 'supertest';
import { errorHandler } from '../middlewares/error.middleware';
import { createAuthRoutes } from '../routes/auth.routes';
import type { RouteGuards } from '../routes/route-guards.type';
import type { AuthService } from '../services/auth/auth.service';
import { AuthController } from './auth.controller';

describe('Registration requires a separate login', () => {
  let app: Express;
  const credentials = {
    fullName: 'Test Registration',
    email: 'registration@example.com',
    password: 'Test-password-123!',
  };
  const auth = {
    signUp: jest
      .fn()
      .mockResolvedValue({ id: 'new-client', email: credentials.email }),
    signUpVendor: jest.fn().mockResolvedValue({
      id: 'new-vendor',
      email: credentials.email,
      role: 'vendor',
    }),
    signIn: jest.fn().mockResolvedValue({
      data: { accessToken: 'access-token', refreshToken: 'refresh-token' },
    }),
  };

  beforeAll(() => {
    app = express();
    app.use(cookieParser());
    app.use(express.json());
    const passThrough: RouteGuards = {
      requireAuth: (_req, _res, next) => next(),
      requireRoles: () => (_req, _res, next) => next(),
      requireActionAccess: () => (_req, _res, next) => next(),
    };
    const controller = new AuthController(auth as unknown as AuthService);
    app.use('/api/auth', createAuthRoutes(controller, passThrough));
    app.use(errorHandler);
  });

  afterEach(() => jest.clearAllMocks());

  it('registers a customer without signing in or issuing session cookies', async () => {
    const response = await request(app)
      .post('/api/auth/sign-up')
      .set('x-app-role', 'client')
      .send(credentials)
      .expect(201);
    expect(response.body.email).toBe(credentials.email);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(auth.signIn).not.toHaveBeenCalled();
    expect(response.body).not.toHaveProperty('accessToken');
  });

  it('registers a vendor without signing in or issuing session cookies', async () => {
    const response = await request(app)
      .post('/api/auth/sign-up/vendor')
      .set('x-app-role', 'vendor')
      .send(credentials)
      .expect(201);
    expect(response.body.user.email).toBe(credentials.email);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(auth.signIn).not.toHaveBeenCalled();
    expect(response.body).not.toHaveProperty('accessToken');
  });

  it('issues the appropriate role session cookies only on explicit login', async () => {
    const response = await request(app)
      .post('/api/auth/sign-in')
      .set('x-app-role', 'client')
      .send({ email: credentials.email, password: credentials.password })
      .expect(201);
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining('accessToken_client='),
        expect.stringContaining('refreshToken_client='),
      ]),
    );
    expect(auth.signIn).toHaveBeenCalledTimes(1);
  });

  it('rejects an incomplete registration without creating an account or a session', async () => {
    const response = await request(app)
      .post('/api/auth/sign-up')
      .send({ email: credentials.email })
      .expect(400);
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(auth.signIn).not.toHaveBeenCalled();
    expect(response.headers['set-cookie']).toBeUndefined();
  });
});
