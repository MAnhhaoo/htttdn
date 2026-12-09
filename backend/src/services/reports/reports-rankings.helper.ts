import { OrderStatus } from '@prisma/client';
import type { PrismaService } from '../../config/database.config';
import type { AnalyticsReportQueryDto } from '../../validators/report.validator';
import { buildAnalyticsPeriodBuckets } from './reports-analytics-buckets.helper';
import { computeOrderNetRatio } from './reports-finance-config.helper';

export interface QuarterlyProductSummary {
  rank: number;
  productId: string;
  productName: string;
  category: string;
  q1: number;
  q2: number;
  q3: number;
  q4: number;
  totalRevenue: number;
  totalQuantity: number;
}

export interface Top5ProductsByQuarterReport {
  year: number;
  totalProductsCount: number;
  products: QuarterlyProductSummary[];
  allProducts: QuarterlyProductSummary[];
  quarters: Array<{
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
    label: string;
    total: number;
    values: Record<string, number>;
  }>;
}

export async function buildTop5ProductsByQuarter(
  prisma: PrismaService,
  targetYear: number,
): Promise<Top5ProductsByQuarterReport> {
  const yearStart = new Date(targetYear, 0, 1, 0, 0, 0, 0);
  const yearEnd = new Date(targetYear, 11, 31, 23, 59, 59, 999);

  const orders = await prisma.extended.order.findMany({
    where: {
      status: OrderStatus.completed,
      createdAt: { gte: yearStart, lte: yearEnd },
    },
    select: {
      id: true,
      createdAt: true,
      subtotalAmount: true,
      discountAmount: true,
      payment: { select: { status: true } },
      details: {
        select: {
          price: true,
          quantity: true,
          productName: true,
          productVariant: {
            select: {
              productColor: {
                select: {
                  product: {
                    select: {
                      id: true,
                      name: true,
                      category: { select: { name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const prodMap = new Map<
    string,
    {
      id: string;
      name: string;
      category: string;
      q: [number, number, number, number];
      totalRevenue: number;
      totalQuantity: number;
    }
  >();

  for (const order of orders ?? []) {
    if (order.payment?.status === 'refunded') continue;
    const monthIdx = new Date(order.createdAt).getMonth();
    const qIdx = Math.min(3, Math.max(0, Math.floor(monthIdx / 3)));
    const netRatio = computeOrderNetRatio(
      order.subtotalAmount,
      order.discountAmount,
    );

    for (const detail of order.details ?? []) {
      const product = detail.productVariant?.productColor?.product;
      const pId = product?.id || detail.productName || 'unknown';
      const pName = product?.name || detail.productName || 'Sản phẩm';
      const pCat = product?.category?.name || 'Khác';
      const qty = detail.quantity || 1;
      const rev = Math.round(Number(detail.price || 0) * qty * netRatio);

      let entry = prodMap.get(pId);
      if (!entry) {
        entry = {
          id: pId,
          name: pName,
          category: pCat,
          q: [0, 0, 0, 0],
          totalRevenue: 0,
          totalQuantity: 0,
        };
        prodMap.set(pId, entry);
      }
      entry.q[qIdx] += rev;
      entry.totalRevenue += rev;
      entry.totalQuantity += qty;
    }
  }

  const sortedAll = Array.from(prodMap.values()).sort(
    (a, b) => b.totalRevenue - a.totalRevenue,
  );
  const top5 = sortedAll.slice(0, 5);
  const top20 = sortedAll.slice(0, 20);

  const toSummary = (
    p: (typeof sortedAll)[number],
    idx: number,
  ): QuarterlyProductSummary => ({
    rank: idx + 1,
    productId: p.id,
    productName: p.name,
    category: p.category,
    q1: p.q[0],
    q2: p.q[1],
    q3: p.q[2],
    q4: p.q[3],
    totalRevenue: p.totalRevenue,
    totalQuantity: p.totalQuantity,
  });

  const products: QuarterlyProductSummary[] = top5.map(toSummary);
  const allProducts: QuarterlyProductSummary[] = top20.map(toSummary);

  const quarterKeys: Array<'Q1' | 'Q2' | 'Q3' | 'Q4'> = [
    'Q1',
    'Q2',
    'Q3',
    'Q4',
  ];
  const quarters = quarterKeys.map((qKey, qIdx) => {
    const values: Record<string, number> = {};
    let total = 0;
    for (const p of top5) {
      values[p.name] = p.q[qIdx];
      total += p.q[qIdx];
    }
    return {
      quarter: qKey,
      label: `Quý ${qIdx + 1}/${targetYear}`,
      total,
      values,
    };
  });

  return {
    year: targetYear,
    totalProductsCount: sortedAll.length,
    products,
    allProducts,
    quarters,
  };
}

export async function buildClientPersonalSpending(
  prisma: PrismaService,
  clientId: string,
) {
  const orders = await prisma.extended.order.findMany({
    where: { clientId },
    select: {
      id: true,
      status: true,
      subtotalAmount: true,
      discountAmount: true,
      totalAmount: true,
      createdAt: true,
      payment: { select: { status: true } },
      details: { select: { quantity: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  let totalSpent = 0;
  let completedSpent = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let totalItemsPurchased = 0;
  let totalSaved = 0;
  const monthMap = new Map<
    string,
    { month: string; spent: number; items: number; orders: number }
  >();

  for (const order of orders) {
    if (order.status === OrderStatus.cancelled) {
      cancelledOrders += 1;
      continue;
    }
    if (order.payment?.status === 'refunded') continue;

    const amount = Number(order.totalAmount || 0);
    const saved = Number(order.discountAmount || 0);
    const items = (order.details ?? []).reduce(
      (sum, d) => sum + (d.quantity || 0),
      0,
    );

    totalSpent += amount;
    totalSaved += saved;
    totalItemsPurchased += items;
    if (order.status === OrderStatus.completed) {
      completedOrders += 1;
      completedSpent += amount;
    }

    const d = new Date(order.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = monthMap.get(key) || {
      month: key,
      spent: 0,
      items: 0,
      orders: 0,
    };
    bucket.spent += amount;
    bucket.items += items;
    bucket.orders += 1;
    monthMap.set(key, bucket);
  }

  return {
    totalOrders: orders.length,
    activeOrders: orders.length - cancelledOrders,
    completedOrders,
    cancelledOrders,
    totalSpent: Math.round(totalSpent),
    completedSpent: Math.round(completedSpent),
    totalItemsPurchased,
    totalSaved: Math.round(totalSaved),
    byMonth: Array.from(monthMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12),
  };
}

export interface VendorTopProductItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  revenue: number;
  orderCount: number;
}

export interface VendorTopCustomerItem {
  id: string;
  name: string;
  totalSpend: number;
  orderCount: number;
  totalItemsPurchased: number;
}

// Tổng hợp bảng xếp hạng Top 10 sản phẩm bán chạy và Top 10 khách hàng mua nhiều nhất của một gian hàng (Vendor)
export async function buildVendorRankings(
  prisma: PrismaService,
  vendorId: string,
  query: AnalyticsReportQueryDto,
) {
  const period = query.period || 'all';
  const currentYear = new Date().getFullYear();
  const targetYear = query.year ? Number(query.year) : currentYear;

  const vendorDetailScope = {
    productVariant: { productColor: { product: { vendorId } } },
  };

  // Xác định mốc thời gian mới nhất trong đơn hàng của vendor để phục vụ lọc theo tuần/tháng
  const minMax = await prisma.extended.order.aggregate({
    where: {
      details: { some: vendorDetailScope },
    },
    _min: { createdAt: true },
    _max: { createdAt: true },
  });

  const minYear = minMax._min?.createdAt
    ? new Date(minMax._min.createdAt).getFullYear()
    : currentYear;
  const maxYear = minMax._max?.createdAt
    ? new Date(minMax._max.createdAt).getFullYear()
    : currentYear;
  const availableYears: number[] = [];
  for (
    let y = Math.min(minYear, currentYear);
    y <= Math.max(maxYear, currentYear);
    y++
  ) {
    availableYears.push(y);
  }

  const { startDate, endDate } = buildAnalyticsPeriodBuckets(
    period,
    targetYear,
    availableYears,
    query,
    minMax._max?.createdAt ?? null,
  );

  const orders = await prisma.extended.order.findMany({
    where: {
      status: OrderStatus.completed,
      ...(period !== 'all'
        ? { createdAt: { gte: startDate, lte: endDate } }
        : {}),
      details: { some: vendorDetailScope },
    },
    select: {
      id: true,
      subtotalAmount: true,
      discountAmount: true,
      payment: { select: { status: true } },
      client: { select: { id: true, fullName: true } },
      details: {
        where: vendorDetailScope,
        select: {
          price: true,
          quantity: true,
          productName: true,
          productVariant: {
            select: {
              productColor: {
                select: {
                  product: {
                    select: {
                      id: true,
                      name: true,
                      category: { select: { name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const productMap = new Map<
    string,
    {
      id: string;
      name: string;
      category: string;
      quantity: number;
      revenue: number;
      orderIds: Set<string>;
    }
  >();
  const customerMap = new Map<
    string,
    {
      id: string;
      name: string;
      totalSpend: number;
      orderIds: Set<string>;
      totalItemsPurchased: number;
    }
  >();

  for (const order of orders ?? []) {
    if (order.payment?.status === 'refunded') continue;
    const netRatio = computeOrderNetRatio(
      order.subtotalAmount,
      order.discountAmount,
    );

    let vendorOrderSpend = 0;
    let vendorOrderQty = 0;

    for (const detail of order.details ?? []) {
      const product = detail.productVariant?.productColor?.product;
      const pId = product?.id || detail.productName || 'unknown';
      const pName = product?.name || detail.productName || 'Sản phẩm';
      const pCat = product?.category?.name || 'Khác';
      const qty = Number(detail.quantity || 1);
      const itemRevenue = Math.round(
        Number(detail.price || 0) * qty * netRatio,
      );

      vendorOrderSpend += itemRevenue;
      vendorOrderQty += qty;

      let pEntry = productMap.get(pId);
      if (!pEntry) {
        pEntry = {
          id: pId,
          name: pName,
          category: pCat,
          quantity: 0,
          revenue: 0,
          orderIds: new Set<string>(),
        };
        productMap.set(pId, pEntry);
      }
      pEntry.quantity += qty;
      pEntry.revenue += itemRevenue;
      pEntry.orderIds.add(order.id);
    }

    if (order.client?.id && vendorOrderQty > 0) {
      let cEntry = customerMap.get(order.client.id);
      if (!cEntry) {
        cEntry = {
          id: order.client.id,
          name: order.client.fullName || 'Khách hàng',
          totalSpend: 0,
          orderIds: new Set<string>(),
          totalItemsPurchased: 0,
        };
        customerMap.set(order.client.id, cEntry);
      }
      cEntry.totalSpend += vendorOrderSpend;
      cEntry.totalItemsPurchased += vendorOrderQty;
      cEntry.orderIds.add(order.id);
    }
  }

  const allProducts: VendorTopProductItem[] = Array.from(
    productMap.values(),
  ).map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    quantity: p.quantity,
    revenue: p.revenue,
    orderCount: p.orderIds.size,
  }));

  const allCustomers: VendorTopCustomerItem[] = Array.from(
    customerMap.values(),
  ).map((c) => ({
    id: c.id,
    name: c.name,
    totalSpend: c.totalSpend,
    orderCount: c.orderIds.size,
    totalItemsPurchased: c.totalItemsPurchased,
  }));

  // Trả về danh sách Top 10 sản phẩm bán chạy và Top 10 khách hàng mua nhiều nhất của gian hàng
  return {
    period,
    year: targetYear,
    totalProductsCount: allProducts.length,
    totalCustomersCount: allCustomers.length,
    topProductsByQuantity: [...allProducts]
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
      .slice(0, 10),
    topProductsByRevenue: [...allProducts]
      .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity)
      .slice(0, 10),
    topCustomersBySpend: [...allCustomers]
      .sort(
        (a, b) =>
          b.totalSpend - a.totalSpend ||
          b.totalItemsPurchased - a.totalItemsPurchased,
      )
      .slice(0, 10),
    topCustomersByPurchase: [...allCustomers]
      .sort(
        (a, b) =>
          b.totalItemsPurchased - a.totalItemsPurchased ||
          b.totalSpend - a.totalSpend,
      )
      .slice(0, 10),
  };
}
