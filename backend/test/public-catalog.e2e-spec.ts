import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import type { PrismaService } from '../src/config/database.config';
import type { CategoryService } from '../src/services/categories/category.service';
import type { ProductService } from '../src/services/products/products.service';

describe('Public catalog (HTTP integration)', () => {
  let app: Express;

  const productId = '33333333-3333-4333-8333-333333333333';
  const productService = {
    getProducts: jest.fn().mockResolvedValue({
      list: [{ id: productId, name: 'Sneaker' }],
      totalPages: 1,
      totalItems: 1,
    }),
    getProductsByCategory: jest.fn().mockResolvedValue({
      list: [{ id: productId, name: 'Sneaker' }],
      totalPages: 1,
      totalItems: 1,
    }),
    getProductById: jest
      .fn()
      .mockResolvedValue({ id: productId, name: 'Sneaker' }),
  };
  const categoryService = {
    getCategories: jest.fn().mockResolvedValue({
      list: [{ id: 'category-1', name: 'Shoes', slug: 'shoes' }],
      totalPages: 1,
      totalItems: 1,
    }),
  };

  beforeAll(() => {
    const created = createApp({
      prisma: {
        extended: { $queryRaw: jest.fn().mockResolvedValue([{ result: 1 }]) },
        $queryRaw: jest.fn().mockResolvedValue([{ result: 1 }]),
      } as unknown as PrismaService,
      productService: productService as unknown as ProductService,
      categoryService: categoryService as unknown as CategoryService,
      enableLogging: false,
    });
    app = created.app;
  });

  it('allows anonymous users to list and read products', async () => {
    await request(app).get('/api/products').expect(200);
    await request(app).get('/api/products/category/shoes').expect(200);
    await request(app).get(`/api/products/${productId}`).expect(200);
  });

  it('allows anonymous users to list categories', async () => {
    const response = await request(app).get('/api/categories').expect(200);

    expect(response.body.list[0].slug).toBe('shoes');
  });

  it('rejects unsupported public catalog filters', async () => {
    const response = await request(app)
      .get('/api/products?status=inactive')
      .expect(400);
    expect(response.body.message).toBe(response.body.errors[0].message);
    expect(response.body.message).not.toBe('ERROR');
    await request(app).get('/api/products?page=0').expect(400);
    await request(app).get('/api/categories?itemPerPage=101').expect(400);
  });

  it('exposes health and Swagger without authentication', async () => {
    const health = await request(app).get('/api/health').expect(200);

    expect(health.body).toMatchObject({ status: 'ok', database: 'up' });
    await request(app).get('/docs').expect(200);
  });

  it('still protects catalog write operations', async () => {
    await request(app).post('/api/products').send({}).expect(401);
    await request(app).post('/api/categories').send({}).expect(401);
    await request(app).get('/api/products/vendor/mine').expect(401);
  });
});
