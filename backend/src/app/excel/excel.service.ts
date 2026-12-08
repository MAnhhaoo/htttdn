import { BadRequestException, Injectable } from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  Prisma,
  StockMovementType,
} from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import { PrismaService } from 'src/common/prisma/prisma.service';
import { PromotionsService } from '../promotions/promotions.service';
import { GetPromotionsQueryDto } from '../promotions/dto/promotion.dto';
import { AnalyticsReportQueryDto } from '../reports/dto/analytics-report.dto';
import { TopProductsPeriodQueryDto } from '../reports/dto/top-products-period.dto';
import { ReportsService } from '../reports/reports.service';
import {
  buildAnalyticsWorkbook,
  buildOrdersWorkbook,
  buildProductsWorkbook,
  buildPromotionsWorkbook,
  buildStockTemplateWorkbook,
  buildTopProductsPeriodWorkbook,
  type VariantExportRow,
} from './excel-export.helper';
import { parseStockImportExcel } from './excel-import.helper';

@Injectable()
export class ExcelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reportsService: ReportsService,
    private readonly promotionsService: PromotionsService,
  ) {}

  async exportAnalytics(query: AnalyticsReportQueryDto): Promise<Buffer> {
    const data = await this.reportsService.analyticsOverview(query);
    return buildAnalyticsWorkbook(data);
  }

  async exportTopProductsPeriod(
    user: UserInfo,
    query: TopProductsPeriodQueryDto,
  ): Promise<Buffer> {
    const report = await this.reportsService.topProductsByPeriod(user, query);
    return buildTopProductsPeriodWorkbook(report, query.productId);
  }

  async exportOrders(
    user: UserInfo,
    filters: {
      status?: string;
      fromDate?: string;
      toDate?: string;
      paymentMethod?: string;
    },
  ): Promise<Buffer> {
    const validStatus =
      filters.status &&
      filters.status !== 'all' &&
      Object.values(OrderStatus).includes(filters.status as OrderStatus)
        ? (filters.status as OrderStatus)
        : undefined;
    const validMethod =
      filters.paymentMethod &&
      filters.paymentMethod !== 'all' &&
      Object.values(PaymentMethod).includes(
        filters.paymentMethod as PaymentMethod,
      )
        ? (filters.paymentMethod as PaymentMethod)
        : undefined;
    const parsedFrom = filters.fromDate ? new Date(filters.fromDate) : null;
    const parsedTo = filters.toDate ? new Date(filters.toDate) : null;
    const validFrom =
      parsedFrom && !Number.isNaN(parsedFrom.getTime())
        ? parsedFrom
        : undefined;
    const validTo =
      parsedTo && !Number.isNaN(parsedTo.getTime()) ? parsedTo : undefined;

    const where: Prisma.OrderWhereInput = {
      ...(user.role === 'vendor' ? { vendorId: user.userID } : {}),
      ...(validStatus ? { status: validStatus } : {}),
      ...(validMethod ? { payment: { is: { method: validMethod } } } : {}),
      ...(validFrom || validTo
        ? {
            createdAt: {
              ...(validFrom ? { gte: validFrom } : {}),
              ...(validTo ? { lte: validTo } : {}),
            },
          }
        : {}),
    };

    const orders = await this.prisma.extended.order.findMany({
      where,
      include: {
        vendor: { select: { storeName: true, fullName: true } },
        payment: { select: { method: true, status: true } },
        details: {
          select: {
            productName: true,
            colorName: true,
            sizeName: true,
            quantity: true,
            price: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 2000,
    });

    return buildOrdersWorkbook(
      orders.map((o) => ({
        orderCode: o.orderCode,
        createdAt: o.createdAt,
        status: o.status,
        receiverName:
          user.role === 'vendor' ? 'Khách hàng MIVA' : o.receiverName,
        receiverPhone: user.role === 'vendor' ? '***' : o.receiverPhone,
        paymentMethod: o.payment?.method ?? 'cod',
        paymentStatus: o.payment?.status ?? 'pending',
        subtotalAmount: Number(o.subtotalAmount),
        productPromoDiscount: Number(o.productPromoDiscount ?? 0),
        invoiceTierDiscount: Number(o.invoiceTierDiscount ?? 0),
        voucherDiscount: Number(o.voucherDiscount ?? 0),
        discountAmount: Number(o.discountAmount),
        totalAmount: Number(o.totalAmount),
        vendorName: o.vendor?.storeName || o.vendor?.fullName || 'Sàn MIVA',
        details: o.details.map((d) => ({
          productName: d.productName || 'Sản phẩm',
          colorName: d.colorName,
          sizeName: d.sizeName,
          quantity: d.quantity,
          price: Number(d.price),
        })),
      })),
    );
  }

  private async loadVariantRows(user: UserInfo): Promise<VariantExportRow[]> {
    const products = await this.prisma.extended.product.findMany({
      where: {
        deletedAt: null,
        ...(user.role === 'vendor' ? { vendorId: user.userID } : {}),
      },
      include: {
        category: { select: { name: true } },
        vendor: { select: { storeName: true, fullName: true } },
        colors: {
          where: { deletedAt: null },
          include: {
            variants: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    const rows: VariantExportRow[] = [];
    for (const p of products) {
      for (const c of p.colors) {
        for (const v of c.variants) {
          rows.push({
            variantId: v.id,
            productName: p.name,
            categoryName: p.category?.name || 'Khác',
            vendorName: p.vendor?.storeName || p.vendor?.fullName || 'Sàn MIVA',
            color: c.color,
            size: v.size,
            price: Number(v.price),
            stock: v.stock,
            status: p.status,
          });
        }
      }
    }
    return rows;
  }

  async exportProducts(user: UserInfo): Promise<Buffer> {
    const rows = await this.loadVariantRows(user);
    return buildProductsWorkbook(rows);
  }

  async exportStockTemplate(user: UserInfo): Promise<Buffer> {
    const rows = await this.loadVariantRows(user);
    return buildStockTemplateWorkbook(rows);
  }

  async exportPromotions(query: GetPromotionsQueryDto): Promise<Buffer> {
    const data = await this.promotionsService.listCampaigns(query);
    return buildPromotionsWorkbook(data.list);
  }

  async importStockFromExcel(buffer: Buffer, user: UserInfo) {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('File Excel không hợp lệ hoặc bị trống');
    }

    const { validRows, skippedZeroCount, errors } =
      await parseStockImportExcel(buffer);

    if (validRows.length === 0) {
      return {
        importedCount: 0,
        skippedCount: skippedZeroCount,
        errors,
      };
    }

    const variantIds = [...new Set(validRows.map((r) => r.variantId))];
    const variants = await this.prisma.extended.productVariant.findMany({
      where: { id: { in: variantIds }, deletedAt: null },
      select: {
        id: true,
        stock: true,
        productColor: {
          select: {
            product: { select: { id: true, vendorId: true, deletedAt: true } },
          },
        },
      },
    });
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    const actionableRows: Array<{
      variantId: string;
      importQuantity: number;
      previousStock: number;
      newStock: number;
      note: string;
    }> = [];

    const runningStock = new Map<string, number>();
    for (const v of variants) {
      runningStock.set(v.id, v.stock);
    }

    for (const row of validRows) {
      const found = variantMap.get(row.variantId);
      if (!found || found.productColor.product.deletedAt) {
        errors.push({
          rowNumber: row.rowNumber,
          message: `Biến thể ${row.variantId} không tồn tại`,
        });
        continue;
      }
      if (
        user.role === 'vendor' &&
        found.productColor.product.vendorId !== user.userID
      ) {
        errors.push({
          rowNumber: row.rowNumber,
          message: `Biến thể ${row.variantId} không thuộc cửa hàng của bạn`,
        });
        continue;
      }

      const prev = runningStock.get(row.variantId) ?? found.stock;
      const next = prev + row.importQuantity;
      runningStock.set(row.variantId, next);
      actionableRows.push({
        variantId: row.variantId,
        importQuantity: row.importQuantity,
        previousStock: prev,
        newStock: next,
        note: row.note || `Nhập kho từ Excel (+${row.importQuantity})`,
      });
    }

    if (actionableRows.length > 0) {
      await this.prisma.extendedTransaction(async (tx) => {
        const movements: Prisma.StockMovementCreateManyInput[] = [];
        for (const row of actionableRows) {
          const updated = await tx.productVariant.update({
            where: { id: row.variantId },
            data: { stock: { increment: row.importQuantity } },
            select: { stock: true },
          });
          const actualNewStock = updated.stock;
          const actualPrevStock = Math.max(
            0,
            actualNewStock - row.importQuantity,
          );
          movements.push({
            productVariantId: row.variantId,
            type: StockMovementType.import,
            quantityChange: row.importQuantity,
            previousStock: actualPrevStock,
            newStock: actualNewStock,
            note: row.note,
            actorRole: user.role,
            actorId: user.userID,
          });
        }
        await tx.stockMovement.createMany({ data: movements });
      });
    }

    return {
      importedCount: actionableRows.length,
      totalQuantityAdded: actionableRows.reduce(
        (sum, r) => sum + r.importQuantity,
        0,
      ),
      skippedCount: skippedZeroCount,
      errors,
    };
  }
}
