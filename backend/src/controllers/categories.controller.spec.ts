import express, { type Express } from 'express';
import request from 'supertest';
import type { PrismaService } from '../config/database.config';
import { errorHandler } from '../middlewares/error.middleware';
import type { RealtimeService } from '../realtime/realtime.service';
import { createCategoriesRoutes } from '../routes/categories.routes';
import type { RouteGuards } from '../routes/route-guards.type';
import { CategoryService } from '../services/categories/category.service';
import { PaginationUtilService } from '../utils/pagination.util';
import { QueryUtilService } from '../utils/query.util';
import { StringUtilService } from '../utils/string.util';
import { CategoriesController } from './categories.controller';

describe('Category writes (HTTP validation regression)', () => {
  let app: Express;
  const id = '11111111-1111-4111-8111-111111111111';
  const category = {
    findUnique: jest.fn().mockResolvedValue(null),
    create: jest
      .fn()
      .mockResolvedValue({ id, name: 'Giày thể thao', slug: 'giay-the-thao' }),
    update: jest
      .fn()
      .mockResolvedValue({ id, name: 'Giày mới', slug: 'giay-the-thao' }),
    softDelete: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const realtime = { emitCategoryUpdated: jest.fn() };

  beforeAll(() => {
    const categoryService = new CategoryService(
      { extended: { category } } as unknown as PrismaService,
      new PaginationUtilService(),
      new QueryUtilService(),
      new StringUtilService(),
      realtime as unknown as RealtimeService,
    );
    const controller = new CategoriesController(categoryService);
    const passThrough: RouteGuards = {
      requireAuth: (_req, _res, next) => next(),
      requireRoles: () => (_req, _res, next) => next(),
      requireActionAccess: () => (_req, _res, next) => next(),
    };

    app = express();
    app.use(express.json());
    app.use('/api/categories', createCategoriesRoutes(controller, passThrough));
    app.use(errorHandler);
  });

  afterEach(() => jest.clearAllMocks());

  it('creates a category using a trimmed name and a generated slug', async () => {
    await request(app)
      .post('/api/categories')
      .send({ name: '  Giày thể thao  ' })
      .expect(201);
    expect(category.create).toHaveBeenCalledWith({
      data: { name: 'Giày thể thao', slug: 'giay-the-thao' },
    });
    expect(realtime.emitCategoryUpdated).toHaveBeenCalledWith(id);
  });

  it.each([
    {},
    { name: '   ' },
    { name: 123 },
    { name: 'a'.repeat(256) },
    { name: 'Giày', description: 'Unsupported database field' },
  ])(
    'rejects invalid create data before it reaches Prisma: %j',
    async (body) => {
      await request(app).post('/api/categories').send(body).expect(400);
      expect(category.create).not.toHaveBeenCalled();
      expect(realtime.emitCategoryUpdated).not.toHaveBeenCalled();
    },
  );

  it('returns conflict for a category whose slug already exists', async () => {
    category.findUnique.mockResolvedValueOnce({ id });
    await request(app)
      .post('/api/categories')
      .send({ name: 'Giày thể thao' })
      .expect(409);
    expect(category.create).not.toHaveBeenCalled();
    expect(realtime.emitCategoryUpdated).not.toHaveBeenCalled();
  });

  it('restores a deleted category when its name is created again', async () => {
    const deletedCategory = {
      id,
      name: 'Giày thể thao',
      slug: 'giay-the-thao',
      deletedAt: new Date(),
    };
    category.findUnique.mockResolvedValueOnce(deletedCategory);
    category.update.mockResolvedValueOnce({
      ...deletedCategory,
      deletedAt: null,
    });

    const response = await request(app)
      .post('/api/categories')
      .send({ name: '  Giày thể thao  ' })
      .expect(201);

    expect(response.body).toMatchObject({
      id,
      name: 'Giày thể thao',
      slug: 'giay-the-thao',
      deletedAt: null,
    });
    expect(category.update).toHaveBeenCalledWith({
      where: { id },
      data: { name: 'Giày thể thao', deletedAt: null },
    });
    expect(category.create).not.toHaveBeenCalled();
    expect(realtime.emitCategoryUpdated).toHaveBeenCalledWith(id);
  });

  it('updates the category name without changing its existing slug', async () => {
    await request(app)
      .patch(`/api/categories/${id}`)
      .send({ name: '  Giày mới  ' })
      .expect(200);
    expect(category.update).toHaveBeenCalledWith({
      where: { id },
      data: { name: 'Giày mới' },
    });
    expect(realtime.emitCategoryUpdated).toHaveBeenCalledWith(id);
  });

  it('rejects unsupported fields on update before reaching Prisma', async () => {
    await request(app)
      .patch(`/api/categories/${id}`)
      .send({ name: 'Giày mới', description: '' })
      .expect(400);
    expect(category.update).not.toHaveBeenCalled();
    expect(realtime.emitCategoryUpdated).not.toHaveBeenCalled();
  });

  it('notifies other clients after deleting a category', async () => {
    await request(app).delete(`/api/categories/${id}`).expect(200);
    expect(realtime.emitCategoryUpdated).toHaveBeenCalledWith(id);
  });

  it('does not notify clients when a database write fails', async () => {
    category.create.mockRejectedValueOnce(new Error('Database unavailable'));
    await request(app)
      .post('/api/categories')
      .send({ name: 'Giày' })
      .expect(500);
    expect(realtime.emitCategoryUpdated).not.toHaveBeenCalled();
  });
});
