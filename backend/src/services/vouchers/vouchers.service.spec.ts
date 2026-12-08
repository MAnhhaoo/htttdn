import { BadRequestException } from '../../errors/http.error';
import {
  DiscountType,
  Prisma,
  ProductStatus,
  VoucherScope,
  VoucherStatus,
} from '@prisma/client';

import { PrismaService } from '../../config/database.config';
import { VouchersService } from './vouchers.service';

describe('VouchersService', () => {
  const vendorId = '11111111-1111-4111-8111-111111111111';
  const productId = '22222222-2222-4222-8222-222222222222';
  const anotherProductId = '33333333-3333-4333-8333-333333333333';

  const variant = (id: string, price: number, selectedProductId: string) => ({
    id,
    productColorId: `${id.slice(0, -1)}a`,
    stock: 10,
    size: 'M',
    price: new Prisma.Decimal(price),
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    productColor: {
      id: `${id.slice(0, -1)}a`,
      productId: selectedProductId,
      color: 'Black',
      imageUrls: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
      product: {
        id: selectedProductId,
        vendorId,
        categoryId: '44444444-4444-4444-8444-444444444444',
        name: 'Product',
        slug: selectedProductId,
        description: null,
        status: ProductStatus.active,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      },
    },
  });

  const voucher = (
    id: string,
    code: string,
    scope: VoucherScope,
    discountType: DiscountType,
    discountValue: number,
  ) => ({
    id,
    userId: vendorId,
    code,
    name: code,
    scope,
    discountType,
    discountValue: new Prisma.Decimal(discountValue),
    minOrderAmount: null,
    maxDiscountAmount: null,
    quantity: 100,
    usedQuantity: 0,
    perUserLimit: 1,
    startDate: new Date(Date.now() - 60_000),
    endDate: new Date(Date.now() + 60_000),
    status: VoucherStatus.active,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    details:
      scope === VoucherScope.vendor ? [{ productId, orderId: null }] : [],
  });

  it('applies vendor first, caps it to eligible products, then applies platform voucher', async () => {
    const db = {
      productVariant: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            variant('55555555-5555-4555-8555-555555555555', 20, productId),
            variant(
              '66666666-6666-4666-8666-666666666666',
              80,
              anotherProductId,
            ),
          ]),
      },
      voucher: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            voucher(
              '77777777-7777-4777-8777-777777777777',
              'PLATFORM10',
              VoucherScope.platform,
              DiscountType.percentage,
              10,
            ),
            voucher(
              '88888888-8888-4888-8888-888888888888',
              'VENDOR30',
              VoucherScope.vendor,
              DiscountType.fixed_amount,
              30,
            ),
          ]),
      },
      voucherDetail: { groupBy: jest.fn().mockResolvedValue([]) },
    };
    const service = new VouchersService({} as PrismaService);
    const result = await service.calculate(
      ['PLATFORM10', 'VENDOR30'],
      '99999999-9999-4999-8999-999999999999',
      [
        {
          productVariantId: '55555555-5555-4555-8555-555555555555',
          quantity: 1,
        },
        {
          productVariantId: '66666666-6666-4666-8666-666666666666',
          quantity: 1,
        },
      ],
      db as never,
    );

    expect(result.applications.map((item) => item.scope)).toEqual([
      VoucherScope.vendor,
      VoucherScope.platform,
    ]);
    expect(result.applications[0].discountAmount.toString()).toBe('20');
    expect(result.applications[1].discountAmount.toString()).toBe('8');
    expect(result.totalAmount.toString()).toBe('72');
  });

  it.each(['perUserLimit', 'quantity'] as const)(
    'accounts for planned %s usage across multiple shops before placing an order',
    async (limit) => {
      const variantId = '55555555-5555-4555-8555-555555555555';
      const selectedVoucher = {
        ...voucher(
          '77777777-7777-4777-8777-777777777777',
          'ONE',
          VoucherScope.platform,
          DiscountType.percentage,
          10,
        ),
        perUserLimit: limit === 'perUserLimit' ? 1 : 100,
        quantity: limit === 'quantity' ? 1 : 100,
      };
      const db = {
        productVariant: {
          findMany: jest
            .fn()
            .mockResolvedValue([variant(variantId, 100, productId)]),
        },
        voucher: { findMany: jest.fn().mockResolvedValue([selectedVoucher]) },
        voucherDetail: { groupBy: jest.fn().mockResolvedValue([]) },
      };
      const service = new VouchersService({} as PrismaService);
      const planned = new Map<string, number>();
      const first = await service.calculate(
        ['ONE'],
        vendorId,
        [{ productVariantId: variantId, quantity: 1 }],
        db as never,
        planned,
      );
      expect(first.totalAmount.toNumber()).toBe(90);
      await expect(
        service.calculate(
          ['ONE'],
          vendorId,
          [{ productVariantId: variantId, quantity: 1 }],
          db as never,
          planned,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('rejects two vouchers of the same scope', async () => {
    const db = {
      productVariant: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            variant('55555555-5555-4555-8555-555555555555', 20, productId),
          ]),
      },
      voucher: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            voucher(
              '77777777-7777-4777-8777-777777777777',
              'ONE',
              VoucherScope.platform,
              DiscountType.percentage,
              10,
            ),
            voucher(
              '88888888-8888-4888-8888-888888888888',
              'TWO',
              VoucherScope.platform,
              DiscountType.percentage,
              20,
            ),
          ]),
      },
      voucherDetail: { groupBy: jest.fn().mockResolvedValue([]) },
    };
    const service = new VouchersService({} as PrismaService);

    await expect(
      service.calculate(
        ['ONE', 'TWO'],
        '99999999-9999-4999-8999-999999999999',
        [
          {
            productVariantId: '55555555-5555-4555-8555-555555555555',
            quantity: 1,
          },
        ],
        db as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reverses removed product-scope details and restores previously reversed ones on update without physical delete', async () => {
    const voucherId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const removedProdId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const restoredProdId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const brandNewProdId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

    const existingVoucher = {
      ...voucher(
        voucherId,
        'VND20',
        VoucherScope.vendor,
        DiscountType.percentage,
        20,
      ),
      vendorId,
      adminId: null,
      details: [
        {
          id: 'vd-active',
          voucherId,
          productId: removedProdId,
          orderId: null,
          reversedAt: null,
        },
      ],
    };

    const tx = {
      voucherDetail: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'vd-active',
            voucherId,
            productId: removedProdId,
            orderId: null,
            reversedAt: null,
          },
          {
            id: 'vd-reversed',
            voucherId,
            productId: restoredProdId,
            orderId: null,
            reversedAt: new Date(),
          },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      voucher: {
        update: jest.fn().mockResolvedValue({
          ...existingVoucher,
          details: [
            {
              id: 'vd-reversed',
              productId: restoredProdId,
              orderId: null,
              reversedAt: null,
            },
            {
              id: 'vd-new',
              productId: brandNewProdId,
              orderId: null,
              reversedAt: null,
            },
          ],
        }),
      },
    };

    const prisma = {
      extended: {
        voucher: { findFirst: jest.fn().mockResolvedValue(existingVoucher) },
        product: { count: jest.fn().mockResolvedValue(2) },
      },
      extendedTransaction: jest.fn((cb: (client: typeof tx) => unknown) =>
        cb(tx),
      ),
    };

    const service = new VouchersService(prisma as unknown as PrismaService);
    await service.update(
      voucherId,
      { productIds: [restoredProdId, brandNewProdId] },
      { userID: vendorId, role: 'vendor' } as any,
    );

    expect(tx.voucherDetail.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['vd-active'] } },
      data: { reversedAt: expect.any(Date) },
    });
    expect(tx.voucherDetail.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['vd-reversed'] } },
      data: { reversedAt: null },
    });
    expect(tx.voucherDetail.createMany).toHaveBeenCalledWith({
      data: [{ voucherId, productId: brandNewProdId }],
    });
  });
});
