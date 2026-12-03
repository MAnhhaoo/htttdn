import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import { ReviewsService } from './reviews.service';

describe('ReviewsService', () => {
  function createDeps() {
    const extended = {
      orderDetail: { findFirst: jest.fn() },
      review: {
        aggregate: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    const prisma = { extended } as unknown as PrismaService;
    const service = new ReviewsService(prisma);
    return { service, extended };
  }

  it('forbids creating a review when order is not completed or does not belong to client', async () => {
    const { service, extended } = createDeps();
    extended.orderDetail.findFirst.mockResolvedValue(null);

    await expect(
      service.create('client-1', {
        orderDetailId: 'od-1',
        rating: 5,
        content: 'Tuyệt vời',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects duplicate active review and restores a previously soft-deleted review', async () => {
    const { service, extended } = createDeps();
    extended.orderDetail.findFirst.mockResolvedValueOnce({
      id: 'od-1',
      review: { id: 'rev-1', deletedAt: null },
      productVariant: { productColor: { productId: 'prod-1' } },
    });

    await expect(
      service.create('client-1', {
        orderDetailId: 'od-1',
        rating: 4,
        content: 'Tốt',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    extended.orderDetail.findFirst.mockResolvedValueOnce({
      id: 'od-1',
      review: { id: 'rev-1', deletedAt: new Date() },
      productVariant: { productColor: { productId: 'prod-1' } },
    });
    extended.review.update.mockResolvedValue({
      id: 'rev-1',
      rating: 5,
      content: 'Đánh giá lại',
      deletedAt: null,
    });

    const restored = await service.create('client-1', {
      orderDetailId: 'od-1',
      rating: 5,
      content: 'Đánh giá lại',
    });

    expect(restored.rating).toBe(5);
    expect(extended.review.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rev-1' },
        data: expect.objectContaining({ rating: 5, deletedAt: null }),
      }),
    );
  });

  it('computes vendor review summary and skips findMany when summaryOnly is true', async () => {
    const { service, extended } = createDeps();
    extended.review.aggregate.mockResolvedValue({
      _avg: { rating: 4.75 },
      _count: { _all: 12 },
    });

    const summaryResult = await service.listForVendor('vendor-1', true);

    expect(summaryResult).toEqual({
      summary: { avgRating: '4.8', reviewCount: 12 },
      list: [],
    });
    expect(extended.review.findMany).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when updating/removing unowned review and supports moderateRemove', async () => {
    const { service, extended } = createDeps();
    extended.review.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.update('client-1', 'rev-missing', { rating: 3 }),
    ).rejects.toBeInstanceOf(NotFoundException);

    extended.review.findFirst.mockResolvedValueOnce({ id: 'rev-2' });
    extended.review.update.mockResolvedValue({
      id: 'rev-2',
      deletedAt: new Date(),
    });

    const moderated = await service.moderateRemove('rev-2');
    expect(moderated.id).toBe('rev-2');
    expect(extended.review.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rev-2' },
        data: { deletedAt: expect.any(Date) },
      }),
    );
  });
});
