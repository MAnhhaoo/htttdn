import { Logger } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import { AnalyticsReportQueryDto } from './dto/analytics-report.dto';
import {
  computeOrderNetRatio,
  getFinanceTierForDate,
  type FinanceConfigTier,
} from './reports-finance-config.helper';
import { buildMultiDimensionStatistics } from './reports-statistics.helper';

export interface ChartBucket {
  key: string;
  label: string;
  date?: string;
  gmv: number;
  cashIn: number;
  adminTax: number;
  orders: number;
  completedOrders: number;
  cancelledOrders: number;
}

function emptyBucket(key: string, label: string, date?: string): ChartBucket {
  return {
    key,
    label,
    ...(date ? { date } : {}),
    gmv: 0,
    cashIn: 0,
    adminTax: 0,
    orders: 0,
    completedOrders: 0,
    cancelledOrders: 0,
  };
}

function buildAnalyticsPeriodBuckets(
  period: string,
  targetYear: number,
  availableYears: number[],
  query: AnalyticsReportQueryDto,
  maxOrderCreatedAt: Date | null,
): { startDate: Date; endDate: Date; chartBuckets: ChartBucket[] } {
  if (period === 'year') {
    return {
      startDate: new Date(Date.UTC(targetYear, 0, 1, 0, 0, 0, 0)),
      endDate: new Date(Date.UTC(targetYear, 11, 31, 23, 59, 59, 999)),
      chartBuckets: Array.from({ length: 12 }, (_, i) =>
        emptyBucket(
          `${targetYear}-${String(i + 1).padStart(2, '0')}`,
          `Tháng ${i + 1}`,
        ),
      ),
    };
  }

  if (period === 'quarter') {
    const quarter = query.quarter ? Number(query.quarter) : 3;
    const startMonth = (quarter - 1) * 3;
    const endMonth = startMonth + 2;
    return {
      startDate: new Date(Date.UTC(targetYear, startMonth, 1, 0, 0, 0, 0)),
      endDate: new Date(Date.UTC(targetYear, endMonth + 1, 0, 23, 59, 59, 999)),
      chartBuckets: [0, 1, 2].map((offset) =>
        emptyBucket(
          `${targetYear}-${String(startMonth + offset + 1).padStart(2, '0')}`,
          `Tháng ${startMonth + offset + 1}`,
        ),
      ),
    };
  }

  if (period === 'month') {
    const month = query.month
      ? Number(query.month)
      : maxOrderCreatedAt &&
          new Date(maxOrderCreatedAt).getFullYear() === targetYear
        ? new Date(maxOrderCreatedAt).getMonth() + 1
        : 9;
    const startDate = new Date(Date.UTC(targetYear, month - 1, 1, 0, 0, 0, 0));
    const lastDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
    const endDate = new Date(
      Date.UTC(targetYear, month - 1, lastDay, 23, 59, 59, 999),
    );
    const monthStr = String(month).padStart(2, '0');
    return {
      startDate,
      endDate,
      chartBuckets: Array.from({ length: lastDay }, (_, i) => {
        const dayStr = String(i + 1).padStart(2, '0');
        return emptyBucket(
          `${targetYear}-${monthStr}-${dayStr}`,
          `${dayStr}/${monthStr}`,
        );
      }),
    };
  }

  if (period === 'week') {
    const refDate =
      maxOrderCreatedAt &&
      new Date(maxOrderCreatedAt).getFullYear() === targetYear
        ? new Date(maxOrderCreatedAt)
        : new Date(Date.UTC(targetYear, 8, 20));
    const dayOfWeek = refDate.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(refDate);
    monday.setUTCDate(refDate.getUTCDate() + diffToMonday);
    monday.setUTCHours(0, 0, 0, 0);
    const endDate = new Date(monday);
    endDate.setUTCDate(monday.getUTCDate() + 6);
    endDate.setUTCHours(23, 59, 59, 999);

    const dayNames = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    return {
      startDate: monday,
      endDate,
      chartBuckets: Array.from({ length: 7 }, (_, i) => {
        const cur = new Date(monday);
        cur.setUTCDate(monday.getUTCDate() + i);
        const curDateStr = cur.toISOString().split('T')[0];
        return emptyBucket(
          curDateStr,
          `${dayNames[i]} (${cur.getUTCDate()}/${cur.getUTCMonth() + 1})`,
          curDateStr,
        );
      }),
    };
  }

  if (period === 'custom') {
    const [sYear, sMonth, sDay] = (query.startDate || '2026-09-19')
      .split('-')
      .map(Number);
    const [eYear, eMonth, eDay] = (query.endDate || '2026-09-29')
      .split('-')
      .map(Number);
    let startDate = new Date(Date.UTC(sYear, sMonth - 1, sDay, 0, 0, 0, 0));
    let endDate = new Date(Date.UTC(eYear, eMonth - 1, eDay, 23, 59, 59, 999));

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      startDate > endDate
    ) {
      const now = new Date();
      endDate = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate(),
          23,
          59,
          59,
          999,
        ),
      );
      startDate = new Date(endDate.getTime() - 6 * 86400000);
      startDate.setUTCHours(0, 0, 0, 0);
    }

    const chartBuckets: ChartBucket[] = [];
    const cur = new Date(startDate);
    let dayGuard = 0;
    while (cur <= endDate && dayGuard < 366) {
      const curDateStr = cur.toISOString().split('T')[0];
      chartBuckets.push(
        emptyBucket(
          curDateStr,
          `${String(cur.getUTCDate()).padStart(2, '0')}/${String(cur.getUTCMonth() + 1).padStart(2, '0')}`,
          curDateStr,
        ),
      );
      cur.setUTCDate(cur.getUTCDate() + 1);
      dayGuard++;
    }
    return { startDate, endDate, chartBuckets };
  }

  return {
    startDate: new Date(Date.UTC(2020, 0, 1, 0, 0, 0, 0)),
    endDate: new Date(Date.UTC(2035, 11, 31, 23, 59, 59, 999)),
    chartBuckets: availableYears
      .map((y) => emptyBucket(`${y}`, `Năm ${y}`))
      .reverse(),
  };
}

function resolveBucketKey(orderDate: Date, period: string): string {
  if (period === 'year' || period === 'quarter') {
    return `${orderDate.getUTCFullYear()}-${String(orderDate.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  if (period === 'month' || period === 'week' || period === 'custom') {
    return orderDate.toISOString().split('T')[0];
  }
  return `${orderDate.getUTCFullYear()}`;
}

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

  for (const order of orders) {
    const bucket = bucketMap.get(
      resolveBucketKey(new Date(order.createdAt), period),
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
      for (const detail of order.details) {
        const product = detail.productVariant?.productColor?.product;
        if (!product) continue;
        const itemRevenue = Math.round(
          Number(detail.price || 0) * (detail.quantity || 1) * netRatio,
        );
        const pItem = productMap.get(product.id) || {
          id: product.id,
          name: product.name,
          category: product.category?.name || 'Khác',
          quantity: 0,
          revenue: 0,
        };
        pItem.quantity += detail.quantity || 1;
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
          vItem.itemsSold += detail.quantity || 1;
          vItem.tax += Math.round((itemRevenue * effectiveTaxRate) / 100);
          vendorMap.set(vendor.id, vItem);
        }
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

  const statisticsTables = await buildMultiDimensionStatistics(
    prisma,
    logger,
    targetYear,
    availableYears,
    startDate,
    endDate,
    orders,
  );

  return {
    period,
    year: targetYear,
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
      .slice(0, 5),
    topProducts: Array.from(productMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5),
    statisticsTables,
  };
}
