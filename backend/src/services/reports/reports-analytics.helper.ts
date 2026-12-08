import { AppLogger as Logger } from '../../config/logger.config';
import { OrderStatus } from '@prisma/client';
import type { PrismaService } from '../../config/database.config';
import { AnalyticsReportQueryDto } from '../../validators/report.validator';
import {
  buildAnalyticsPeriodBuckets,
  type ChartBucket,
  resolveBucketKey,
} from './reports-analytics-buckets.helper';
import {
  computeOrderNetRatio,
  getFinanceTierForDate,
  type FinanceConfigTier,
} from './reports-finance-config.helper';
import { buildTop5ProductsByQuarter } from './reports-rankings.helper';
import { buildMultiDimensionStatistics } from './reports-statistics.helper';

export type { ChartBucket };

export async function buildAnalyticsOverview(
  prisma: PrismaService,
  logger: Logger,
  financeHistory: FinanceConfigTier[],
  query: AnalyticsReportQueryDto,
) {
  const currentTier = financeHistory[financeHistory.length - 1];
  const feePerVendor =
    query.vendorRegistrationFee !== undefined &&
    Number.isFinite(Number(query.vendorRegistrationFee))
      ? Number(query.vendorRegistrationFee)
      : currentTier.vendorRegistrationFee;
  const taxRatePercent =
    query.commissionTaxRate !== undefined &&
    Number.isFinite(Number(query.commissionTaxRate))
      ? Number(query.commissionTaxRate)
      : currentTier.commissionTaxRate;

  const orderDateRange = await prisma.extended.order.aggregate({
    _min: { createdAt: true },
    _max: { createdAt: true },
  });

  const minYear = orderDateRange._min.createdAt
    ? new Date(orderDateRange._min.createdAt).getFullYear()
    : 2025;
  const maxYear = orderDateRange._max.createdAt
    ? new Date(orderDateRange._max.createdAt).getFullYear()
    : new Date().getFullYear();
  const availableYears: number[] = [];
  for (let y = maxYear; y >= minYear; y--) availableYears.push(y);
  if (!availableYears.length) availableYears.push(new Date().getFullYear());

  const targetYear = query.year ? Number(query.year) : availableYears[0];
  const period = query.period || 'month';
  const { startDate, endDate, chartBuckets } = buildAnalyticsPeriodBuckets(
    period,
    targetYear,
    availableYears,
    query,
    orderDateRange._max.createdAt,
  );

  const [
    activeVendorsCount,
    activeClientsCount,
    totalClientsCount,
    totalProductsCount,
    totalSystemOrdersCount,
    newVendorsInPeriod,
    orders,
    allVendors,
  ] = await Promise.all([
    prisma.extended.vendor.count({
      where: { deletedAt: null, status: 'active' },
    }),
    prisma.extended.client.count({
      where: { deletedAt: null, status: 'active' },
    }),
    prisma.extended.client.count({ where: { deletedAt: null } }),
    prisma.extended.product.count({ where: { deletedAt: null } }),
    prisma.extended.order.count(),
    prisma.extended.vendor.count({
      where: {
        deletedAt: null,
        status: 'active',
        approvalStatus: 'approved',
        createdAt: { gte: startDate, lte: endDate },
      },
    }),
    prisma.extended.order.findMany({
      where: { createdAt: { gte: startDate, lte: endDate } },
      select: {
        id: true,
        createdAt: true,
        status: true,
        subtotalAmount: true,
        discountAmount: true,
        totalAmount: true,
        client: { select: { id: true, fullName: true, email: true } },
        payment: { select: { status: true, method: true, amount: true } },
        details: {
          select: {
            price: true,
            quantity: true,
            productVariant: {
              select: {
                productColor: {
                  select: {
                    product: {
                      select: {
                        id: true,
                        name: true,
                        vendor: {
                          select: { id: true, storeName: true, fullName: true },
                        },
                        category: { select: { id: true, name: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.extended.vendor.findMany({
      where: {
        deletedAt: null,
        status: 'active',
        approvalStatus: 'approved',
      },
      select: { id: true, createdAt: true, subscriptionFee: true },
    }),
  ]);

  let totalGmv = 0;
  let totalCashIn = 0;
  let orderTaxRevenue = 0;
  let completedOrdersCount = 0;
  let cancelledOrdersCount = 0;
  const bucketMap = new Map(chartBuckets.map((b) => [b.key, b]));
  const vendorMap = new Map<
    string,
    {
      id: string;
      name: string;
      sales: number;
      orderCount: Set<string>;
      itemsSold: number;
      tax: number;
    }
  >();
  const productMap = new Map<
    string,
    {
      id: string;
      name: string;
      category: string;
      quantity: number;
      revenue: number;
    }
  >();
  const clientMap = new Map<
    string,
    {
      id: string;
      name: string;
      email: string;
      totalSpend: number;
      orderCount: number;
      totalItemsPurchased: number;
    }
  >();
  let totalItemsPurchased = 0;

  for (const order of orders) {
    const bucket = bucketMap.get(
      resolveBucketKey(new Date(order.createdAt), period, query.quarter),
    );
    if (bucket) bucket.orders += 1;

    const orderAmount = Number(order.totalAmount || 0);
    const isRefunded = order.payment?.status === 'refunded';
    let orderCashIn = 0;
    if (order.payment?.status === 'paid') {
      orderCashIn = Number(order.payment.amount || orderAmount);
    } else if (
      !isRefunded &&
      order.payment?.method === 'cod' &&
      order.status === OrderStatus.completed
    ) {
      orderCashIn = orderAmount;
    }
    totalCashIn += orderCashIn;
    if (bucket) bucket.cashIn += orderCashIn;

    if (order.status === OrderStatus.completed && !isRefunded) {
      completedOrdersCount++;
      totalGmv += orderAmount;
      const effectiveTaxRate = getFinanceTierForDate(
        order.createdAt,
        financeHistory,
      ).commissionTaxRate;
      const tax = Math.round((orderAmount * effectiveTaxRate) / 100);
      orderTaxRevenue += tax;

      if (bucket) {
        bucket.completedOrders += 1;
        bucket.gmv += orderAmount;
        bucket.adminTax += tax;
      }

      const netRatio = computeOrderNetRatio(
        order.subtotalAmount,
        order.discountAmount,
      );
      let orderItemsCount = 0;
      for (const detail of order.details) {
        const qty = detail.quantity || 1;
        orderItemsCount += qty;
        const product = detail.productVariant?.productColor?.product;
        if (!product) continue;
        const itemRevenue = Math.round(
          Number(detail.price || 0) * qty * netRatio,
        );
        const pItem = productMap.get(product.id) || {
          id: product.id,
          name: product.name,
          category: product.category?.name || 'Khác',
          quantity: 0,
          revenue: 0,
        };
        pItem.quantity += qty;
        pItem.revenue += itemRevenue;
        productMap.set(product.id, pItem);

        const vendor = product.vendor;
        if (vendor) {
          const vItem = vendorMap.get(vendor.id) || {
            id: vendor.id,
            name: vendor.storeName || vendor.fullName || 'Gian hàng đối tác',
            sales: 0,
            orderCount: new Set<string>(),
            itemsSold: 0,
            tax: 0,
          };
          vItem.sales += itemRevenue;
          vItem.orderCount.add(order.id);
          vItem.itemsSold += qty;
          vItem.tax += Math.round((itemRevenue * effectiveTaxRate) / 100);
          vendorMap.set(vendor.id, vItem);
        }
      }
      totalItemsPurchased += orderItemsCount;
      if (order.client?.id) {
        const cItem = clientMap.get(order.client.id) || {
          id: order.client.id,
          name: order.client.fullName || 'Khách hàng',
          email: order.client.email || '',
          totalSpend: 0,
          orderCount: 0,
          totalItemsPurchased: 0,
        };
        cItem.totalSpend += orderAmount;
        cItem.orderCount += 1;
        cItem.totalItemsPurchased += orderItemsCount;
        clientMap.set(order.client.id, cItem);
      }
    } else if (order.status === OrderStatus.cancelled) {
      cancelledOrdersCount++;
      if (bucket) bucket.cancelledOrders += 1;
    }
  }

  let vendorFeeRevenue = 0;
  let allTimeVendorFeeRevenue = 0;
  for (const v of allVendors) {
    const fee =
      Number(v.subscriptionFee) ||
      getFinanceTierForDate(v.createdAt, financeHistory).vendorRegistrationFee;
    allTimeVendorFeeRevenue += fee;
    if (period === 'all') {
      vendorFeeRevenue += fee;
    } else {
      const createdAt = new Date(v.createdAt);
      if (createdAt >= startDate && createdAt <= endDate) {
        vendorFeeRevenue += fee;
      }
    }
  }

  const [statisticsTables, top5ProductsByQuarter] = await Promise.all([
    buildMultiDimensionStatistics(
      prisma,
      logger,
      targetYear,
      availableYears,
      startDate,
      endDate,
      orders,
    ),
    buildTop5ProductsByQuarter(prisma, targetYear),
  ]);

  const allProductsArr = Array.from(productMap.values());
  const allClientsArr = Array.from(clientMap.values());

  return {
    period,
    year: targetYear,
    quarter: period === 'quarter' ? (query.quarter ?? 3) : undefined,
    month: period === 'month' ? query.month : undefined,
    availableYears,
    dateRange: {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
    },
    financeConfig: {
      vendorRegistrationFee: feePerVendor,
      commissionTaxRate: taxRatePercent,
      history: financeHistory,
    },
    summary: {
      totalGmv,
      totalCustomerSpend: totalGmv,
      totalItemsPurchased,
      totalCashIn,
      totalAdminRevenue: vendorFeeRevenue + orderTaxRevenue,
      vendorFeeRevenue,
      allTimeVendorFeeRevenue,
      newVendorsInPeriod,
      orderTaxRevenue,
      vendorNetRevenue: totalGmv - orderTaxRevenue,
      totalOrdersCount: orders.length,
      totalSystemOrdersCount,
      completedOrdersCount,
      cancelledOrdersCount,
      conversionRate:
        orders.length > 0
          ? Number(((completedOrdersCount / orders.length) * 100).toFixed(1))
          : 0,
      activeVendorsCount,
      activeClientsCount,
      totalClientsCount,
      totalProductsCount,
    },
    chartData: chartBuckets,
    topVendors: Array.from(vendorMap.values())
      .map((v) => ({
        id: v.id,
        name: v.name,
        sales: v.sales,
        orderCount: v.orderCount.size,
        itemsSold: v.itemsSold,
        tax: v.tax,
        netEarnings: v.sales - v.tax,
      }))
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 10),
    topProducts: [...allProductsArr]
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 10),
    topProductsByRevenue: [...allProductsArr]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10),
    topCustomersBySpend: [...allClientsArr]
      .sort((a, b) => b.totalSpend - a.totalSpend)
      .slice(0, 10),
    topCustomersByPurchase: [...allClientsArr]
      .sort((a, b) => b.totalItemsPurchased - a.totalItemsPurchased)
      .slice(0, 10),
    top5ProductsByQuarter,
    statisticsTables,
  };
}
