import { OrderStatus } from '@prisma/client';
import type { PrismaService } from 'src/common/prisma/prisma.service';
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
  products: QuarterlyProductSummary[];
  quarters: Array<{
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
    label: string;
    total: number;
    values: Record<string, number>;
  }>;
}

export type PeriodGranularity = 'month' | 'quarter' | 'year';

export interface PeriodBucket {
  key: string;
  label: string;
}

export interface TopProductPeriodRow {
  rank: number;
  productId: string;
  productName: string;
  category: string;
  totalQuantity: number;
  totalRevenue: number;
  revenueByBucket: Record<string, number>;
  quantityByBucket: Record<string, number>;
}

export interface TopProductsPeriodReport {
  granularity: PeriodGranularity;
  year: number;
  limit: number;
  availableYears: number[];
  buckets: PeriodBucket[];
  totals: {
    totalQuantity: number;
    totalRevenue: number;
  };
  products: TopProductPeriodRow[];
}

export async function buildTopProductsPeriodStats(
  prisma: PrismaService,
  options: {
    granularity?: PeriodGranularity;
    year?: number;
    limit?: number;
    vendorId?: string;
  },
): Promise<TopProductsPeriodReport> {
  const nowYear = new Date().getFullYear();
  const granularity: PeriodGranularity = options.granularity ?? 'quarter';
  const targetYear = options.year ?? nowYear;
  const limit = Math.min(10, Math.max(1, options.limit ?? 5));
  const vendorScope = options.vendorId ? { vendorId: options.vendorId } : {};

  const yearAgg = await prisma.extended.order.aggregate({
    where: {
      status: OrderStatus.completed,
      ...vendorScope,
    },
    _min: { createdAt: true },
    _max: { createdAt: true },
  });

  const minYear = yearAgg?._min?.createdAt
    ? Math.min(nowYear, new Date(yearAgg._min.createdAt).getFullYear())
    : nowYear;
  const maxYear = yearAgg?._max?.createdAt
    ? Math.max(nowYear, new Date(yearAgg._max.createdAt).getFullYear())
    : nowYear;

  const availableYearSet = new Set<number>([nowYear, targetYear]);
  for (let y = minYear; y <= maxYear; y++) {
    availableYearSet.add(y);
  }
  const availableYears = Array.from(availableYearSet).sort((a, b) => b - a);

  let buckets: PeriodBucket[];
  let rangeStart: Date | undefined;
  let rangeEnd: Date | undefined;

  if (granularity === 'month') {
    buckets = Array.from({ length: 12 }, (_, idx) => ({
      key: `T${idx + 1}`,
      label: `T${idx + 1}`,
    }));
    rangeStart = new Date(targetYear, 0, 1, 0, 0, 0, 0);
    rangeEnd = new Date(targetYear, 11, 31, 23, 59, 59, 999);
  } else if (granularity === 'year') {
    const startYear = Math.min(minYear, nowYear - 2);
    const yearsAsc: number[] = [];
    for (let y = startYear; y <= maxYear; y++) {
      yearsAsc.push(y);
    }
    buckets = yearsAsc.map((y) => ({ key: String(y), label: String(y) }));
  } else {
    buckets = [
      { key: 'Q1', label: 'Q1' },
      { key: 'Q2', label: 'Q2' },
      { key: 'Q3', label: 'Q3' },
      { key: 'Q4', label: 'Q4' },
    ];
    rangeStart = new Date(targetYear, 0, 1, 0, 0, 0, 0);
    rangeEnd = new Date(targetYear, 11, 31, 23, 59, 59, 999);
  }

  const orders = await prisma.extended.order.findMany({
    where: {
      status: OrderStatus.completed,
      ...vendorScope,
      ...(rangeStart && rangeEnd
        ? { createdAt: { gte: rangeStart, lte: rangeEnd } }
        : {}),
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

  const bucketKeys = new Set(buckets.map((b) => b.key));
  const prodMap = new Map<
    string,
    {
      productId: string;
      productName: string;
      category: string;
      totalQuantity: number;
      totalRevenue: number;
      revenueByBucket: Record<string, number>;
      quantityByBucket: Record<string, number>;
    }
  >();

  const createEmptyBucketRecord = (): Record<string, number> => {
    const record: Record<string, number> = {};
    for (const b of buckets) {
      record[b.key] = 0;
    }
    return record;
  };

  for (const order of orders ?? []) {
    if (order.payment?.status === 'refunded') continue;

    const created = new Date(order.createdAt);
    const monthIdx = created.getMonth();
    const bucketKey =
      granularity === 'month'
        ? `T${monthIdx + 1}`
        : granularity === 'year'
          ? String(created.getFullYear())
          : `Q${Math.min(4, Math.max(1, Math.floor(monthIdx / 3) + 1))}`;

    if (!bucketKeys.has(bucketKey)) continue;

    const netRatio = computeOrderNetRatio(
      order.subtotalAmount,
      order.discountAmount,
    );

    for (const detail of order.details ?? []) {
      const product = detail.productVariant?.productColor?.product;
      const pId = product?.id || detail.productName || 'unknown';
      const pName = product?.name || detail.productName || 'Sản phẩm';
      const pCat = product?.category?.name || 'Khác';
      const qty = Math.max(0, Number(detail.quantity || 0));
      const rev = Math.round(Number(detail.price || 0) * qty * netRatio);

      let entry = prodMap.get(pId);
      if (!entry) {
        entry = {
          productId: pId,
          productName: pName,
          category: pCat,
          totalQuantity: 0,
          totalRevenue: 0,
          revenueByBucket: createEmptyBucketRecord(),
          quantityByBucket: createEmptyBucketRecord(),
        };
        prodMap.set(pId, entry);
      }

      entry.revenueByBucket[bucketKey] += rev;
      entry.quantityByBucket[bucketKey] += qty;
      entry.totalRevenue += rev;
      entry.totalQuantity += qty;
    }
  }

  const ranked = Array.from(prodMap.values())
    .sort(
      (a, b) =>
        b.totalQuantity - a.totalQuantity || b.totalRevenue - a.totalRevenue,
    )
    .slice(0, limit);

  const products: TopProductPeriodRow[] = ranked.map((p, idx) => ({
    rank: idx + 1,
    productId: p.productId,
    productName: p.productName,
    category: p.category,
    totalQuantity: p.totalQuantity,
    totalRevenue: p.totalRevenue,
    revenueByBucket: p.revenueByBucket,
    quantityByBucket: p.quantityByBucket,
  }));

  const totals = products.reduce(
    (acc, item) => ({
      totalQuantity: acc.totalQuantity + item.totalQuantity,
      totalRevenue: acc.totalRevenue + item.totalRevenue,
    }),
    { totalQuantity: 0, totalRevenue: 0 },
  );

  return {
    granularity,
    year: targetYear,
    limit,
    availableYears,
    buckets,
    totals,
    products,
  };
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

  const top5 = Array.from(prodMap.values())
    .sort((a, b) => b.totalRevenue - a.totalRevenue)
    .slice(0, 5);

  const products: QuarterlyProductSummary[] = top5.map((p, idx) => ({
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
  }));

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
    products,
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
