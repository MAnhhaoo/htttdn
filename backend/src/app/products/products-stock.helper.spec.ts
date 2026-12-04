import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { StockMovementType } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import type { RealtimeService } from '../realtime/realtime.service';
import { adjustVariantStock } from './products-stock.helper';

describe('products-stock.helper (adjustVariantStock)', () => {
  const vendorId = '11111111-1111-4111-8111-111111111111';
  const variantId = '22222222-2222-4222-8222-222222222222';
  const productId = '33333333-3333-4333-8333-333333333333';

  const sampleVariant = {
    id: variantId,
    size: 'M',
    stock: 10,
    price: 250_000,
    productColor: {
      color: 'Đen',
      product: {
        id: productId,
        name: 'Áo sơ mi',
        vendorId,
        deletedAt: null,
      },
    },
  };

  const realtime = {
    emitProductUpdated: jest.fn(),
  } as unknown as RealtimeService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('atomically increments stock on import and writes exact StockMovement', async () => {
    const tx = {
      productVariant: {
        update: jest.fn().mockResolvedValue({
          id: variantId,
          size: 'M',
          stock: 25,
          price: 250_000,
        }),
      },
      stockMovement: {
        create: jest.fn().mockResolvedValue({ id: 'sm-1' }),
      },
    };
    const prisma = {
      extended: {
        productVariant: {
          findFirst: jest.fn().mockResolvedValue(sampleVariant),
        },
      },
      extendedTransaction: jest.fn((cb: (client: typeof tx) => unknown) =>
        cb(tx),
      ),
    } as unknown as PrismaService;

    const user = { userID: vendorId, role: 'vendor' } as UserInfo;
    await adjustVariantStock(
      prisma,
      realtime,
      variantId,
      { type: StockMovementType.import, quantityChange: 15, note: 'Nhập lô 1' },
      user,
    );

    expect(tx.productVariant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: variantId },
        data: { stock: { increment: 15 } },
      }),
    );
    expect(tx.stockMovement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        previousStock: 10,
        newStock: 25,
        quantityChange: 15,
        type: StockMovementType.import,
      }),
    });
  });

  it('rejects negative adjustment when conditional decrement fails (prevents negative stock)', async () => {
    const tx = {
      productVariant: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      stockMovement: { create: jest.fn() },
    };
    const prisma = {
      extended: {
        productVariant: {
          findFirst: jest.fn().mockResolvedValue(sampleVariant),
        },
      },
      extendedTransaction: jest.fn((cb: (client: typeof tx) => unknown) =>
        cb(tx),
      ),
    } as unknown as PrismaService;

    const user = { userID: vendorId, role: 'vendor' } as UserInfo;
    await expect(
      adjustVariantStock(
        prisma,
        realtime,
        variantId,
        { type: StockMovementType.adjustment, quantityChange: -20 },
        user,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('blocks another vendor from adjusting stock (IDOR check)', async () => {
    const prisma = {
      extended: {
        productVariant: {
          findFirst: jest.fn().mockResolvedValue(sampleVariant),
        },
      },
    } as unknown as PrismaService;

    const otherVendor = {
      userID: '99999999-9999-4999-8999-999999999999',
      role: 'vendor',
    } as UserInfo;

    await expect(
      adjustVariantStock(
        prisma,
        realtime,
        variantId,
        { type: StockMovementType.import, quantityChange: 5 },
        otherVendor,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
