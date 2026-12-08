import { AppLogger as Logger } from '../../config/logger.config';
import { OrderStatus } from '@prisma/client';
import type { PrismaService } from '../../config/database.config';
import {
  aggregateQuartersFromMonths,
  type MonthlyStatRow,
} from './reports-finance-config.helper';

export interface FallbackOrderRow {
  createdAt: Date | string;
  status: OrderStatus;
  subtotalAmount: unknown;
  discountAmount: unknown;
  totalAmount: unknown;
}

interface SqlMonthRow {
  month: number;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  allOrdersAmount: number;
}

interface SqlYearRow {
  year: number;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  allOrdersAmount: number;
}

interface SqlEmployeeRow {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  department: string;
  position: string;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  subtotalAmount: number;
  discountAmount: number;
  completedAmount: number;
  totalOrderAmount: number;
}

interface SqlProductRow {
  productId: string;
  productName: string;
  categoryName: string;
  vendorName: string;
  orderCount: number;
  completedOrderCount: number;
  totalQuantity: number;
  allQuantity: number;
  unitPrice: number;
  grossAmount: number;
  netAmount: number;
  allGrossAmount: number;
}

function createEmptyMonthRows(targetYear: number): MonthlyStatRow[] {
  return Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    return {
      month: m,
      quarter: Math.ceil(m / 3),
      label: `Tháng ${m}/${targetYear}`,
      totalOrders: 0,
      completedOrders: 0,
      cancelledOrders: 0,
      subtotalAmount: 0,
      discountAmount: 0,
      totalAmount: 0,
      allOrdersAmount: 0,
    };
  });
}

function buildFallbackStatistics(
  targetYear: number,
  availableYears: number[],
  fallbackOrders: FallbackOrderRow[],
) {
  const defaultMonths = createEmptyMonthRows(targetYear);
  for (const o of fallbackOrders) {
    const d = new Date(o.createdAt);
    if (d.getUTCFullYear() === targetYear) {
      const mItem = defaultMonths[d.getUTCMonth()];
      if (mItem) {
        mItem.totalOrders += 1;
        mItem.allOrdersAmount += Number(o.totalAmount || 0);
        if (o.status === OrderStatus.completed) {
          mItem.completedOrders += 1;
          mItem.subtotalAmount += Number(o.subtotalAmount || 0);
          mItem.discountAmount += Number(o.discountAmount || 0);
          mItem.totalAmount += Number(o.totalAmount || 0);
        } else if (o.status === OrderStatus.cancelled) {
          mItem.cancelledOrders += 1;
        }
      }
    }
  }
  return {
    byMonth: defaultMonths,
    byQuarter: aggregateQuartersFromMonths(defaultMonths, targetYear),
    byYear: availableYears.map((y) => ({
      year: y,
      label: `Năm ${y}`,
      totalOrders: 0,
      completedOrders: 0,
      cancelledOrders: 0,
      subtotalAmount: 0,
      discountAmount: 0,
      totalAmount: 0,
      allOrdersAmount: 0,
    })),
    byEmployee: [],
    byProduct: [],
  };
}

export async function buildMultiDimensionStatistics(
  prisma: PrismaService,
  logger: Logger,
  targetYear: number,
  availableYears: number[],
  startDate: Date,
  endDate: Date,
  fallbackOrders: FallbackOrderRow[] = [],
) {
  const yearStart = new Date(Date.UTC(targetYear, 0, 1, 0, 0, 0, 0));
  const yearEnd = new Date(Date.UTC(targetYear, 11, 31, 23, 59, 59, 999));
  const defaultMonths = createEmptyMonthRows(targetYear);

  try {
    if (typeof prisma.extended.$queryRaw === 'function') {
      const [monthRows, yearRows, employeeRows, productRows] =
        await Promise.all([
          prisma.extended.$queryRaw<SqlMonthRow[]>`
            SELECT
              EXTRACT(MONTH FROM o."createdAt" AT TIME ZONE 'UTC')::int AS month,
              COUNT(*)::int AS "totalOrders",
              COUNT(*) FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded')::int AS "completedOrders",
              COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS "cancelledOrders",
              COALESCE(SUM(o."subtotalAmount") FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded'), 0)::float8 AS "subtotalAmount",
              COALESCE(SUM(o."discountAmount") FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded'), 0)::float8 AS "discountAmount",
              COALESCE(SUM(o."totalAmount") FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded'), 0)::float8 AS "totalAmount",
              COALESCE(SUM(o."totalAmount"), 0)::float8 AS "allOrdersAmount"
            FROM "Order" o
            LEFT JOIN "Payment" pay ON pay."orderId" = o.id
            WHERE o."createdAt" >= ${yearStart} AND o."createdAt" <= ${yearEnd}
            GROUP BY EXTRACT(MONTH FROM o."createdAt" AT TIME ZONE 'UTC')
            ORDER BY month ASC
          `,
          prisma.extended.$queryRaw<SqlYearRow[]>`
            SELECT
              EXTRACT(YEAR FROM o."createdAt" AT TIME ZONE 'UTC')::int AS year,
              COUNT(*)::int AS "totalOrders",
              COUNT(*) FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded')::int AS "completedOrders",
              COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS "cancelledOrders",
              COALESCE(SUM(o."subtotalAmount") FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded'), 0)::float8 AS "subtotalAmount",
              COALESCE(SUM(o."discountAmount") FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded'), 0)::float8 AS "discountAmount",
              COALESCE(SUM(o."totalAmount") FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded'), 0)::float8 AS "totalAmount",
              COALESCE(SUM(o."totalAmount"), 0)::float8 AS "allOrdersAmount"
            FROM "Order" o
            LEFT JOIN "Payment" pay ON pay."orderId" = o.id
            GROUP BY EXTRACT(YEAR FROM o."createdAt" AT TIME ZONE 'UTC')
            ORDER BY year DESC
          `,
          prisma.extended.$queryRaw<SqlEmployeeRow[]>`
            WITH period_orders AS (
              SELECT o.id, o.status, o."subtotalAmount", o."discountAmount", o."totalAmount",
                COALESCE(pay.status::text, '') AS "payStatus"
              FROM "Order" o
              LEFT JOIN "Payment" pay ON pay."orderId" = o.id
              WHERE o."createdAt" >= ${startDate} AND o."createdAt" <= ${endDate}
            ),
            emp_orders AS (
              SELECT s."carrierId" AS "employeeId", s."orderId" AS "orderId"
              FROM "Shipment" s
              JOIN period_orders po ON po.id = s."orderId"
              WHERE s."carrierId" IS NOT NULL
              UNION
              SELECT h."employeeId" AS "employeeId", h."orderId" AS "orderId"
              FROM "OrderStatusHistory" h
              JOIN period_orders po ON po.id = h."orderId"
              WHERE h."employeeId" IS NOT NULL
            )
            SELECT
              e.id AS "employeeId",
              e."employeeCode" AS "employeeCode",
              e."fullName" AS "fullName",
              e.department AS "department",
              e.position AS "position",
              COUNT(o.id)::int AS "totalOrders",
              COUNT(o.id) FILTER (WHERE o.status = 'completed' AND o."payStatus" <> 'refunded')::int AS "completedOrders",
              COUNT(o.id) FILTER (WHERE o.status = 'cancelled')::int AS "cancelledOrders",
              COALESCE(SUM(o."subtotalAmount") FILTER (WHERE o.status = 'completed' AND o."payStatus" <> 'refunded'), 0)::float8 AS "subtotalAmount",
              COALESCE(SUM(o."discountAmount") FILTER (WHERE o.status = 'completed' AND o."payStatus" <> 'refunded'), 0)::float8 AS "discountAmount",
              COALESCE(SUM(o."totalAmount") FILTER (WHERE o.status = 'completed' AND o."payStatus" <> 'refunded'), 0)::float8 AS "completedAmount",
              COALESCE(SUM(o."totalAmount"), 0)::float8 AS "totalOrderAmount"
            FROM "Employee" e
            LEFT JOIN emp_orders eo ON eo."employeeId" = e.id
            LEFT JOIN period_orders o ON o.id = eo."orderId"
            WHERE e."deletedAt" IS NULL
            GROUP BY e.id, e."employeeCode", e."fullName", e.department, e.position
            ORDER BY "completedAmount" DESC, "totalOrders" DESC, e."employeeCode" ASC
          `,
          prisma.extended.$queryRaw<SqlProductRow[]>`
            SELECT
              p.id AS "productId",
              p.name AS "productName",
              COALESCE(c.name, 'Khác') AS "categoryName",
              COALESCE(v."storeName", v."fullName", 'MIVA') AS "vendorName",
              COUNT(DISTINCT o.id)::int AS "orderCount",
              COUNT(DISTINCT o.id) FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded')::int AS "completedOrderCount",
              COALESCE(SUM(od.quantity) FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded'), 0)::int AS "totalQuantity",
              COALESCE(SUM(od.quantity), 0)::int AS "allQuantity",
              COALESCE(AVG(od.price), 0)::float8 AS "unitPrice",
              COALESCE(SUM(od.price * od.quantity) FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded'), 0)::float8 AS "grossAmount",
              COALESCE(
                SUM(
                  (od.price * od.quantity) *
                  CASE
                    WHEN o."subtotalAmount" > 0 AND o."discountAmount" > 0
                    THEN GREATEST(0, (o."subtotalAmount" - o."discountAmount") / o."subtotalAmount")
                    ELSE 1
                  END
                ) FILTER (WHERE o.status = 'completed' AND COALESCE(pay.status::text, '') <> 'refunded'),
                0
              )::float8 AS "netAmount",
              COALESCE(SUM(od.price * od.quantity), 0)::float8 AS "allGrossAmount"
            FROM "OrderDetail" od
            INNER JOIN "Order" o ON o.id = od."orderId"
            LEFT JOIN "Payment" pay ON pay."orderId" = o.id
            INNER JOIN "ProductVariant" pv ON pv.id = od."productVariantId"
            INNER JOIN "ProductColor" pc ON pc.id = pv."productColorId"
            INNER JOIN "Product" p ON p.id = pc."productId"
            LEFT JOIN "Category" c ON c.id = p."categoryId"
            LEFT JOIN "Vendor" v ON v.id = p."vendorId"
            WHERE o."createdAt" >= ${startDate} AND o."createdAt" <= ${endDate}
            GROUP BY p.id, p.name, c.name, v."storeName", v."fullName"
            ORDER BY "netAmount" DESC, "totalQuantity" DESC
          `,
        ]);

      for (const r of monthRows) {
        const target = defaultMonths[r.month - 1];
        if (target) {
          target.totalOrders = Number(r.totalOrders || 0);
          target.completedOrders = Number(r.completedOrders || 0);
          target.cancelledOrders = Number(r.cancelledOrders || 0);
          target.subtotalAmount = Math.round(Number(r.subtotalAmount || 0));
          target.discountAmount = Math.round(Number(r.discountAmount || 0));
          target.totalAmount = Math.round(Number(r.totalAmount || 0));
          target.allOrdersAmount = Math.round(Number(r.allOrdersAmount || 0));
        }
      }

      const yearMap = new Map(
        availableYears.map((y) => [
          y,
          {
            year: y,
            label: `Năm ${y}`,
            totalOrders: 0,
            completedOrders: 0,
            cancelledOrders: 0,
            subtotalAmount: 0,
            discountAmount: 0,
            totalAmount: 0,
            allOrdersAmount: 0,
          },
        ]),
      );
      for (const r of yearRows) {
        const y = Number(r.year);
        yearMap.set(y, {
          year: y,
          label: `Năm ${y}`,
          totalOrders: Number(r.totalOrders || 0),
          completedOrders: Number(r.completedOrders || 0),
          cancelledOrders: Number(r.cancelledOrders || 0),
          subtotalAmount: Math.round(Number(r.subtotalAmount || 0)),
          discountAmount: Math.round(Number(r.discountAmount || 0)),
          totalAmount: Math.round(Number(r.totalAmount || 0)),
          allOrdersAmount: Math.round(Number(r.allOrdersAmount || 0)),
        });
      }

      return {
        byMonth: defaultMonths,
        byQuarter: aggregateQuartersFromMonths(defaultMonths, targetYear),
        byYear: Array.from(yearMap.values()).sort((a, b) => b.year - a.year),
        byEmployee: employeeRows.map((e) => ({
          ...e,
          totalOrders: Number(e.totalOrders || 0),
          completedOrders: Number(e.completedOrders || 0),
          cancelledOrders: Number(e.cancelledOrders || 0),
          subtotalAmount: Math.round(Number(e.subtotalAmount || 0)),
          discountAmount: Math.round(Number(e.discountAmount || 0)),
          completedAmount: Math.round(Number(e.completedAmount || 0)),
          totalOrderAmount: Math.round(Number(e.totalOrderAmount || 0)),
        })),
        byProduct: productRows.map((p) => ({
          ...p,
          orderCount: Number(p.orderCount || 0),
          completedOrderCount: Number(p.completedOrderCount || 0),
          totalQuantity: Number(p.totalQuantity || 0),
          allQuantity: Number(p.allQuantity || 0),
          unitPrice: Math.round(Number(p.unitPrice || 0)),
          grossAmount: Math.round(Number(p.grossAmount || 0)),
          netAmount: Math.round(Number(p.netAmount || 0)),
          allGrossAmount: Math.round(Number(p.allGrossAmount || 0)),
        })),
      };
    }
  } catch (error) {
    logger.warn(
      `Fallback sang tổng hợp bộ nhớ cho statisticsTables: ${(error as Error).message}`,
    );
  }

  return buildFallbackStatistics(targetYear, availableYears, fallbackOrders);
}
