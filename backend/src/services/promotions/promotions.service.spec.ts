import {
  DiscountType,
  Prisma,
  ProductStatus,
  VoucherScope,
  VoucherStatus,
} from '@prisma/client';
import { PrismaService } from '../../config/database.config';
import { VouchersService } from '../vouchers/vouchers.service';
import {
  type ActiveCampaignRecord,
  evaluateCartPromotions,
} from './promotions-pricing.helper';
import { PromotionsService } from './promotions.service';
import { UpdatePromotionCampaignSchema } from '../../validators/promotion.validator';

describe('Promotions 3-Tier Pricing', () => {
  const discountedProductId = '11111111-1111-4111-8111-111111111111';
  const unrelatedProductId = '22222222-2222-4222-8222-222222222222';
  const campaignId = '33333333-3333-4333-8333-333333333333';

  const activeCampaign: ActiveCampaignRecord = {
    id: campaignId,
    code: 'SALE-2026-SUMMER',
    name: 'Khuyến mãi Hè 2026',
    year: 2026,
    season: 'Hè',
    startDate: new Date(Date.now() - 86_400_000),
    endDate: new Date(Date.now() + 86_400_000),
    productDiscounts: [
      {
        id: 'pd-1',
        campaignId,
        productId: discountedProductId,
        discountType: DiscountType.percentage,
        discountValue: new Prisma.Decimal(20),
        maxDiscountAmount: new Prisma.Decimal(200_000),
      },
    ],
    invoiceTiers: [
      {
        id: 'tier-silver',
        campaignId,
        tierName: 'Hoá đơn Bạc (từ 500k)',
        invoiceType: 'silver',
        minOrderAmount: new Prisma.Decimal(500_000),
        maxOrderAmount: new Prisma.Decimal(999_999),
        discountType: DiscountType.fixed_amount,
        discountValue: new Prisma.Decimal(50_000),
        maxDiscountAmount: null,
      },
      {
        id: 'tier-gold',
        campaignId,
        tierName: 'Hoá đơn Vàng (từ 1 triệu)',
        invoiceType: 'gold',
        minOrderAmount: new Prisma.Decimal(1_000_000),
        maxOrderAmount: null,
        discountType: DiscountType.percentage,
        discountValue: new Prisma.Decimal(10),
        maxDiscountAmount: new Prisma.Decimal(150_000),
      },
    ],
  };

  it('discounts ONLY products included in an active annual campaign and leaves unrelated products at full price', () => {
    const result = evaluateCartPromotions(
      [
        { productId: discountedProductId, amount: new Prisma.Decimal(400_000) },
        { productId: unrelatedProductId, amount: new Prisma.Decimal(300_000) },
      ],
      [activeCampaign],
    );

    // 20% of 400k = 80k on discountedProductId; 0 on unrelatedProductId
    expect(result.appliedProductPromos).toHaveLength(1);
    expect(result.appliedProductPromos[0].productId).toBe(discountedProductId);
    expect(result.productPromoDiscount.toNumber()).toBe(80_000);
    // Amount after product promo = 700k - 80k = 620k -> qualifies for Silver tier (50k)
    expect(result.amountAfterProductPromo.toNumber()).toBe(620_000);
    expect(result.appliedInvoiceTier?.invoiceType).toBe('silver');
    expect(result.invoiceTierDiscount.toNumber()).toBe(50_000);
    expect(result.amountAfterInvoiceTier.toNumber()).toBe(570_000);
    // Next tier hint should point to Gold tier (shortfall = 1,000,000 - 620,000 = 380,000)
    expect(result.nextInvoiceTier?.invoiceType).toBe('gold');
    expect(result.nextInvoiceTier?.shortfall).toBe(380_000);
  });

  it('applies zero promotion discount when no campaign is active', () => {
    const result = evaluateCartPromotions(
      [{ productId: discountedProductId, amount: new Prisma.Decimal(500_000) }],
      [],
    );

    expect(result.productPromoDiscount.toNumber()).toBe(0);
    expect(result.invoiceTierDiscount.toNumber()).toBe(0);
    expect(result.appliedProductPromos).toHaveLength(0);
    expect(result.appliedInvoiceTier).toBeNull();
    expect(result.amountAfterInvoiceTier.toNumber()).toBe(500_000);
  });

  it('stacks Tier 1 (KM SP) + Tier 2 (Invoice Tier) + Tier 3 (Voucher) in VouchersService.calculate', async () => {
    const variant1 = '55555555-5555-4555-8555-555555555555';
    const variant2 = '66666666-6666-4666-8666-666666666666';

    const makeVariant = (id: string, price: number, prodId: string) => ({
      id,
      productColorId: `${id.slice(0, -1)}a`,
      size: 'L',
      stock: 20,
      price: new Prisma.Decimal(price),
      deletedAt: null,
      productColor: {
        id: `${id.slice(0, -1)}a`,
        productId: prodId,
        color: 'Black',
        imageUrls: [],
        deletedAt: null,
        product: {
          id: prodId,
          vendorId: '77777777-7777-4777-8777-777777777777',
          categoryId: '88888888-8888-4888-8888-888888888888',
          name: 'Item',
          slug: prodId,
          status: ProductStatus.active,
          deletedAt: null,
        },
      },
    });

    const db = {
      productVariant: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            makeVariant(variant1, 1_000_000, discountedProductId),
            makeVariant(variant2, 500_000, unrelatedProductId),
          ]),
      },
      voucher: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: '99999999-9999-4999-8999-999999999999',
            code: 'EXTRA50K',
            name: 'Giảm thêm 50k',
            scope: VoucherScope.platform,
            discountType: DiscountType.fixed_amount,
            discountValue: new Prisma.Decimal(50_000),
            minOrderAmount: null,
            maxDiscountAmount: null,
            quantity: 100,
            usedQuantity: 0,
            perUserLimit: 1,
            startDate: new Date(Date.now() - 60_000),
            endDate: new Date(Date.now() + 60_000),
            status: VoucherStatus.active,
            deletedAt: null,
            details: [],
          },
        ]),
      },
      voucherDetail: { groupBy: jest.fn().mockResolvedValue([]) },
    };

    const vouchersService = new VouchersService({} as PrismaService);
    const calc = await vouchersService.calculate(
      ['EXTRA50K'],
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      [
        { productVariantId: variant1, quantity: 1 },
        { productVariantId: variant2, quantity: 1 },
      ],
      db as never,
      new Map(),
      [activeCampaign],
    );

    // Subtotal = 1,500,000
    // Tier 1 (KM SP): 20% of 1,000,000 = 200,000 (unrelated 500k gets 0) -> after T1 = 1,300,000
    // Tier 2 (Gold Invoice Tier): 10% of 1,300,000 = 130,000 (<= cap 150,000) -> after T2 = 1,170,000
    // Tier 3 (Voucher EXTRA50K): 50,000 -> total = 1,120,000
    expect(calc.subtotalAmount.toNumber()).toBe(1_500_000);
    expect(calc.productPromoDiscount.toNumber()).toBe(200_000);
    expect(calc.invoiceTierDiscount.toNumber()).toBe(130_000);
    expect(calc.voucherDiscount.toNumber()).toBe(50_000);
    expect(calc.discountAmount.toNumber()).toBe(380_000);
    expect(calc.totalAmount.toNumber()).toBe(1_120_000);
  });

  it('syncs PromotionProductDiscount on updateCampaign without deleteMany P2002 collision', async () => {
    const keptProd = discountedProductId;
    const removedProd = unrelatedProductId;
    const newProd = '44444444-4444-4444-8444-444444444444';

    const tx = {
      promotionProductDiscount: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        upsert: jest.fn().mockResolvedValue({}),
      },
      promotionInvoiceTier: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      promotionCampaign: {
        update: jest.fn().mockResolvedValue({
          id: campaignId,
          code: 'SALE-2026',
          name: 'Updated',
          year: 2026,
          season: null,
          isActive: true,
          status: 'active',
          startDate: new Date(),
          endDate: new Date(Date.now() + 86_400_000),
          productDiscounts: [],
          invoiceTiers: [],
          vouchers: [],
        }),
      },
    };

    const prisma = {
      extended: {
        promotionCampaign: {
          findFirst: jest.fn().mockResolvedValue({
            id: campaignId,
            code: 'SALE-2026',
            startDate: new Date('2026-01-01T00:00:00Z'),
            endDate: new Date('2026-12-31T23:59:59Z'),
          }),
        },
        product: { count: jest.fn().mockResolvedValue(2) },
      },
      extendedTransaction: jest.fn((cb: (client: typeof tx) => unknown) =>
        cb(tx),
      ),
    };

    const service = new PromotionsService(prisma as unknown as PrismaService);
    await service.updateCampaign(campaignId, {
      productDiscounts: [
        {
          productId: keptProd,
          discountType: DiscountType.percentage,
          discountValue: 25,
        },
        {
          productId: newProd,
          discountType: DiscountType.fixed_amount,
          discountValue: 50_000,
        },
      ],
    });

    expect(tx.promotionProductDiscount.updateMany).toHaveBeenCalledWith({
      where: {
        campaignId,
        deletedAt: null,
        productId: { notIn: [keptProd, newProd] },
      },
      data: { deletedAt: expect.any(Date) },
    });
    expect(tx.promotionProductDiscount.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { campaignId_productId: { campaignId, productId: keptProd } },
        update: expect.objectContaining({ discountValue: 25, deletedAt: null }),
      }),
    );
    expect(tx.promotionProductDiscount.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { campaignId_productId: { campaignId, productId: newProd } },
        create: expect.objectContaining({
          campaignId,
          productId: newProd,
          discountValue: 50_000,
        }),
      }),
    );
  });

  it('preserves omitted fields as undefined on UpdatePromotionCampaignSchema so partial PATCH never wipes invoiceTiers', () => {
    const parsed = UpdatePromotionCampaignSchema.parse({
      productDiscounts: [
        {
          productId: discountedProductId,
          discountType: DiscountType.percentage,
          discountValue: 20,
        },
      ],
    });
    expect(parsed.productDiscounts).toHaveLength(1);
    expect(parsed.invoiceTiers).toBeUndefined();
    expect(parsed.status).toBeUndefined();
    expect(parsed.isActive).toBeUndefined();
  });

  it('rejects activating an expired promotion campaign until its endDate is extended', async () => {
    const prisma = {
      extended: {
        promotionCampaign: {
          findFirst: jest.fn().mockResolvedValue({
            id: campaignId,
            endDate: new Date(Date.now() - 86_400_000),
            status: 'expired',
          }),
          update: jest.fn(),
        },
      },
    };
    const service = new PromotionsService(prisma as unknown as PrismaService);
    await expect(service.toggleActive(campaignId, true)).rejects.toThrow(
      /hết hạn/i,
    );
    expect(prisma.extended.promotionCampaign.update).not.toHaveBeenCalled();
  });
});
