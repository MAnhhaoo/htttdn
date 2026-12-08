import { AnalyticsReportQueryDto } from '../../validators/report.validator';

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

export function buildAnalyticsPeriodBuckets(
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
    if (query.quarter === 'all') {
      return {
        startDate: new Date(Date.UTC(targetYear, 0, 1, 0, 0, 0, 0)),
        endDate: new Date(Date.UTC(targetYear, 11, 31, 23, 59, 59, 999)),
        chartBuckets: [1, 2, 3, 4].map((q) =>
          emptyBucket(`${targetYear}-Q${q}`, `Quý ${q}`),
        ),
      };
    }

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

export function resolveBucketKey(
  orderDate: Date,
  period: string,
  quarter?: number | 'all',
): string {
  if (period === 'quarter' && quarter === 'all') {
    const q = Math.floor(orderDate.getUTCMonth() / 3) + 1;
    return `${orderDate.getUTCFullYear()}-Q${q}`;
  }
  if (period === 'year' || period === 'quarter') {
    return `${orderDate.getUTCFullYear()}-${String(orderDate.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  if (period === 'month' || period === 'week' || period === 'custom') {
    return orderDate.toISOString().split('T')[0];
  }
  return `${orderDate.getUTCFullYear()}`;
}
