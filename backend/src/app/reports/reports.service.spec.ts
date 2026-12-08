import { PrismaService } from 'src/common/prisma/prisma.service';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  it('returns multi-dimension invoice statistics tables (byMonth, byQuarter, byYear, byEmployee, byProduct) using SQL GROUP BY', async () => {
    const queryRawMock = jest
      .fn()
      // 1. monthRows
      .mockResolvedValueOnce([
        {
          month: 10,
          totalOrders: 4,
          completedOrders: 3,
          cancelledOrders: 1,
          subtotalAmount: 2000000,
          discountAmount: 200000,
          totalAmount: 1500000,
          allOrdersAmount: 1800000,
        },
      ])
      // 2. yearRows
      .mockResolvedValueOnce([
        {
          year: 2026,
          totalOrders: 10,
          completedOrders: 8,
          cancelledOrders: 2,
          subtotalAmount: 5000000,
          discountAmount: 400000,
          totalAmount: 3900000,
          allOrdersAmount: 4600000,
        },
      ])
      // 3. employeeRows
      .mockResolvedValueOnce([
        {
          employeeId: 'emp-1',
          employeeCode: 'NV001',
          fullName: 'Nguyễn Văn A',
          department: 'Phòng Vận chuyển & Giao nhận',
          position: 'Bưu tá',
          totalOrders: 6,
          completedOrders: 5,
          cancelledOrders: 1,
          subtotalAmount: 3000000,
          discountAmount: 150000,
          completedAmount: 2500000,
          totalOrderAmount: 2850000,
        },
      ])
      // 4. productRows
      .mockResolvedValueOnce([
        {
          productId: 'prod-1',
          productName: 'Áo Khoác Nam',
          categoryName: 'Áo Khoác',
          vendorName: 'Routine Official',
          orderCount: 5,
          completedOrderCount: 4,
          totalQuantity: 9,
          allQuantity: 10,
          unitPrice: 350000,
          grossAmount: 3150000,
          netAmount: 2800000,
          allGrossAmount: 3500000,
        },
      ]);

    const prisma = {
      order: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(10),
        aggregate: jest.fn().mockResolvedValue({
          _min: { createdAt: new Date('2025-01-01T00:00:00.000Z') },
          _max: { createdAt: new Date('2026-10-31T00:00:00.000Z') },
        }),
      },
      vendor: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(5),
      },
      client: {
        count: jest.fn().mockResolvedValue(20),
      },
      product: {
        count: jest.fn().mockResolvedValue(15),
      },
      employee: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      $queryRaw: queryRawMock,
    };
    Object.assign(prisma, { extended: prisma });

    const service = new ReportsService(prisma as unknown as PrismaService);
    const result = await service.analyticsOverview({
      period: 'year',
      year: 2026,
      vendorRegistrationFee: 2000000,
      commissionTaxRate: 8,
    });

    expect(queryRawMock).toHaveBeenCalledTimes(4);
    expect(result.statisticsTables).toBeDefined();
    expect(result.statisticsTables.byMonth).toHaveLength(12);
    const octRow = result.statisticsTables.byMonth.find((m) => m.month === 10);
    expect(octRow).toEqual(
      expect.objectContaining({
        month: 10,
        label: 'Tháng 10/2026',
        totalOrders: 4,
        completedOrders: 3,
        totalAmount: 1500000,
        allOrdersAmount: 1800000,
      }),
    );

    // Quarter 4 derived in O(1) from months 10-12
    expect(result.statisticsTables.byQuarter).toHaveLength(4);
    const q4Row = result.statisticsTables.byQuarter.find(
      (q) => q.quarter === 4,
    );
    expect(q4Row).toEqual(
      expect.objectContaining({
        quarter: 4,
        totalOrders: 4,
        completedOrders: 3,
        totalAmount: 1500000,
        allOrdersAmount: 1800000,
      }),
    );

    expect(result.statisticsTables.byYear).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          year: 2026,
          label: 'Năm 2026',
          totalOrders: 10,
          totalAmount: 3900000,
          allOrdersAmount: 4600000,
        }),
      ]),
    );

    expect(result.statisticsTables.byEmployee).toEqual([
      expect.objectContaining({
        employeeId: 'emp-1',
        employeeCode: 'NV001',
        fullName: 'Nguyễn Văn A',
        totalOrders: 6,
        completedAmount: 2500000,
        totalOrderAmount: 2850000,
      }),
    ]);

    expect(result.statisticsTables.byProduct).toEqual([
      expect.objectContaining({
        productId: 'prod-1',
        productName: 'Áo Khoác Nam',
        totalQuantity: 9,
        grossAmount: 3150000,
        netAmount: 2800000,
      }),
    ]);
  });

  it('customerReport avoids unbounded clientId IN (...) in platform view and aggregates accurately', async () => {
    const prisma = {
      order: {
        findMany: jest.fn(),
      },
      client: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'c-1', dateOfBirth: new Date('2000-05-10'), gender: 'female' },
          { id: 'c-2', dateOfBirth: null, gender: null },
        ]),
      },
      productFavorite: {
        findMany: jest.fn().mockResolvedValue([
          {
            product: {
              id: 'p-1',
              name: 'Đầm Lụa',
              category: { id: 'cat-1', name: 'Đầm' },
            },
          },
        ]),
      },
      orderDetail: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    Object.assign(prisma, { extended: prisma });

    const service = new ReportsService(prisma as unknown as PrismaService);
    const report = await service.customerReport(
      { userID: 'admin-1', role: 'admin' } as any,
      { limit: 5 },
    );

    expect(prisma.order.findMany).not.toHaveBeenCalled();
    expect(prisma.productFavorite.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          client: { deletedAt: null },
        }),
      }),
    );
    expect(report.customerCount).toBe(2);
    expect(report.interests.favoriteProducts).toEqual([
      { id: 'p-1', name: 'Đầm Lụa', count: 1 },
    ]);
  });

  it('customerDemographicsAndPreferences computes ageGroupAnalysis in single O(F + D) pass', async () => {
    const dob25 = new Date();
    dob25.setFullYear(dob25.getFullYear() - 28);

    const prisma = {
      client: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'c-1',
            fullName: 'Trần Thị B',
            email: 'b@example.com',
            phone: '0901234567',
            gender: 'female',
            dateOfBirth: dob25,
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
            status: 'active',
          },
        ]),
      },
      productFavorite: {
        findMany: jest.fn().mockResolvedValue([
          {
            clientId: 'c-1',
            productId: 'p-1',
            product: {
              id: 'p-1',
              name: 'Áo Sơ Mi',
              categoryId: 'cat-1',
              category: { name: 'Áo' },
              vendorId: 'v-1',
              vendor: {
                id: 'v-1',
                storeName: 'Routine Official',
                fullName: 'Routine',
                avatarUrl: null,
              },
            },
          },
        ]),
      },
      orderDetail: {
        findMany: jest.fn().mockResolvedValue([
          {
            quantity: 2,
            price: 250000,
            order: {
              id: 'ord-1',
              clientId: 'c-1',
              status: 'completed',
              subtotalAmount: 500000,
              discountAmount: 50000,
            },
            productVariant: {
              productColor: {
                product: {
                  id: 'p-1',
                  name: 'Áo Sơ Mi',
                  categoryId: 'cat-1',
                  category: { name: 'Áo' },
                  vendorId: 'v-1',
                  vendor: {
                    id: 'v-1',
                    storeName: 'Routine Official',
                    fullName: 'Routine',
                    avatarUrl: null,
                  },
                },
              },
            },
          },
        ]),
      },
      cartItem: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    Object.assign(prisma, { extended: prisma });

    const service = new ReportsService(prisma as unknown as PrismaService);
    const res = await service.customerDemographicsAndPreferences({
      page: 1,
      itemPerPage: 10,
    });

    const group25 = res.ageGroupAnalysis.find((g) => g.key === '25_34');
    expect(group25).toEqual({
      key: '25_34',
      label: '25 - 34 tuổi',
      clientCount: 1,
      percentage: 100,
      topFavoriteVendor: { name: 'Routine Official', count: 1 },
      topPurchasedVendor: { name: 'Routine Official', count: 2 },
      totalSpent: 450000,
    });
    expect(res.clients.list[0]).toEqual(
      expect.objectContaining({
        id: 'c-1',
        totalOrders: 1,
        totalSpent: 450000,
        topStorePurchased: 'Routine Official',
        favoritesCount: 1,
      }),
    );
  });

  it('builds topProductsByPeriod for quarter/month/year, ranks by quantity, excludes refunded, and enforces vendorId scope', async () => {
    const findManyMock = jest.fn().mockResolvedValue([
      {
        id: 'ord-q1',
        createdAt: new Date(2026, 1, 15), // Feb 2026 -> Q1 / T2
        subtotalAmount: 1000000,
        discountAmount: 100000, // netRatio = 0.9
        payment: { status: 'paid' },
        details: [
          {
            price: 500000,
            quantity: 2,
            productName: 'Áo Lụa',
            productVariant: {
              productColor: {
                product: {
                  id: 'p-1',
                  name: 'Áo Lụa',
                  category: { name: 'Áo' },
                },
              },
            },
          },
        ],
      },
      {
        id: 'ord-q3',
        createdAt: new Date(2026, 7, 10), // Aug 2026 -> Q3 / T8
        subtotalAmount: 1200000,
        discountAmount: 0,
        payment: { status: 'paid' },
        details: [
          {
            price: 200000,
            quantity: 6,
            productName: 'Áo Thun Cotton',
            productVariant: {
              productColor: {
                product: {
                  id: 'p-2',
                  name: 'Áo Thun Cotton',
                  category: { name: 'Áo' },
                },
              },
            },
          },
        ],
      },
      {
        id: 'ord-refunded',
        createdAt: new Date(2026, 4, 1), // May 2026 -> should be excluded
        subtotalAmount: 500000,
        discountAmount: 0,
        payment: { status: 'refunded' },
        details: [
          {
            price: 500000,
            quantity: 10,
            productName: 'Đơn hoàn tiền',
            productVariant: {
              productColor: {
                product: {
                  id: 'p-refund',
                  name: 'Đơn hoàn tiền',
                  category: { name: 'Khác' },
                },
              },
            },
          },
        ],
      },
    ]);

    const aggregateMock = jest.fn().mockResolvedValue({
      _min: { createdAt: new Date(2025, 0, 1) },
      _max: { createdAt: new Date(2026, 11, 1) },
    });

    const prisma = {
      order: {
        findMany: findManyMock,
        aggregate: aggregateMock,
      },
    };
    Object.assign(prisma, { extended: prisma });

    const service = new ReportsService(prisma as unknown as PrismaService);

    // Vendor scope check + quarterly aggregation
    const vendorReport = await service.topProductsByPeriod(
      {
        userID: 'vendor-99',
        userEmail: 'v@miva.vn',
        fullName: 'Vendor Test',
        phone: null,
        avatar: null,
        gender: null,
        address: null,
        role: 'vendor',
      },
      { granularity: 'quarter', year: 2026, limit: 5 },
    );

    expect(aggregateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'completed',
          vendorId: 'vendor-99',
        }),
      }),
    );
    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'completed',
          vendorId: 'vendor-99',
        }),
      }),
    );

    expect(vendorReport.buckets.map((b) => b.key)).toEqual([
      'Q1',
      'Q2',
      'Q3',
      'Q4',
    ]);
    // Ranked by quantity DESC: p-2 (qty 6) before p-1 (qty 2); refunded excluded
    expect(vendorReport.products).toHaveLength(2);
    expect(vendorReport.products[0]).toEqual(
      expect.objectContaining({
        rank: 1,
        productId: 'p-2',
        totalQuantity: 6,
        totalRevenue: 1200000,
        revenueByBucket: { Q1: 0, Q2: 0, Q3: 1200000, Q4: 0 },
        quantityByBucket: { Q1: 0, Q2: 0, Q3: 6, Q4: 0 },
      }),
    );
    expect(vendorReport.products[1]).toEqual(
      expect.objectContaining({
        rank: 2,
        productId: 'p-1',
        totalQuantity: 2,
        totalRevenue: 900000,
        revenueByBucket: { Q1: 900000, Q2: 0, Q3: 0, Q4: 0 },
        quantityByBucket: { Q1: 2, Q2: 0, Q3: 0, Q4: 0 },
      }),
    );
    expect(vendorReport.totals).toEqual({
      totalQuantity: 8,
      totalRevenue: 2100000,
    });

    // Monthly mode for Admin (no vendorId)
    const adminMonthly = await service.topProductsByPeriod(
      {
        userID: 'admin-1',
        userEmail: 'admin@miva.vn',
        fullName: 'Admin Test',
        phone: null,
        avatar: null,
        gender: null,
        address: null,
        role: 'admin',
      },
      { granularity: 'month', year: 2026, limit: 5 },
    );
    expect(adminMonthly.buckets).toHaveLength(12);
    expect(adminMonthly.products[0].quantityByBucket.T8).toBe(6);
    expect(adminMonthly.products[1].revenueByBucket.T2).toBe(900000);
  });

  it('returns vendor-scoped topBuyers in customerReport and excludes refunded orders', async () => {
    const orderFindMany = jest.fn().mockResolvedValue([{ clientId: 'c-1' }]);
    const detailFindMany = jest.fn().mockResolvedValue([
      {
        quantity: 2,
        price: 300000,
        orderId: 'o-1',
        order: {
          id: 'o-1',
          clientId: 'c-1',
          createdAt: new Date('2026-11-20T10:00:00.000Z'),
          subtotalAmount: 600000,
          discountAmount: 60000,
          payment: { status: 'paid' },
          client: {
            id: 'c-1',
            fullName: 'Nguyễn Minh Khuê',
            email: 'minhkhue@miva.vn',
          },
        },
        productVariant: {
          productColor: {
            product: {
              id: 'p-1',
              name: 'Áo Sơ Mi Lụa',
              category: { id: 'cat-1', name: 'Áo' },
            },
          },
        },
      },
      {
        quantity: 5,
        price: 500000,
        orderId: 'o-ref',
        order: {
          id: 'o-ref',
          clientId: 'c-2',
          createdAt: new Date('2026-11-21T10:00:00.000Z'),
          subtotalAmount: 2500000,
          discountAmount: 0,
          payment: { status: 'refunded' },
          client: {
            id: 'c-2',
            fullName: 'Khách Hoàn Tiền',
            email: 'refund@miva.vn',
          },
        },
        productVariant: {
          productColor: {
            product: {
              id: 'p-1',
              name: 'Áo Sơ Mi Lụa',
              category: { id: 'cat-1', name: 'Áo' },
            },
          },
        },
      },
    ]);

    const prisma = {
      order: { findMany: orderFindMany },
      orderDetail: { findMany: detailFindMany },
      client: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'c-1', dateOfBirth: null, gender: null }]),
      },
      productFavorite: { findMany: jest.fn().mockResolvedValue([]) },
    };
    Object.assign(prisma, { extended: prisma });

    const service = new ReportsService(prisma as unknown as PrismaService);
    const report = await service.customerReport(
      {
        userID: 'vendor-77',
        userEmail: 'v77@miva.vn',
        fullName: 'Shop 77',
        phone: null,
        avatar: null,
        gender: null,
        address: null,
        role: 'vendor',
      },
      { limit: 10 },
    );

    expect(detailFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          productVariant: {
            productColor: { product: { vendorId: 'vendor-77' } },
          },
        }),
      }),
    );
    expect(report.topBuyers).toHaveLength(1);
    expect(report.topBuyers[0]).toEqual(
      expect.objectContaining({
        clientId: 'c-1',
        fullName: 'Nguyễn Minh Khuê',
        maskedEmail: 'mi***@miva.vn',
        orderCount: 1,
        totalItemsPurchased: 2,
        totalSpend: 540000,
        topProductName: 'Áo Sơ Mi Lụa',
      }),
    );
  });
});
