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
