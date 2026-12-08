import { BadRequestException } from '../../errors/http.error';
import {
  OrderStatus,
  PaymentMethod,
  Prisma,
  StockMovementType,
} from '@prisma/client';
import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import { PromotionsService } from '../promotions/promotions.service';
import { GetPromotionsQueryDto } from '../../validators/promotion.validator';
import { AnalyticsReportQueryDto } from '../../validators/report.validator';
import { ReportsService } from '../reports/reports.service';
import {
  buildAnalyticsWorkbook,
  buildOrdersWorkbook,
  buildProductsWorkbook,
  buildPromotionsWorkbook,
  buildStockTemplateWorkbook,
  type VariantExportRow,
} from './excel-export.helper';
import { parseStockImportExcel } from './excel-import.helper';

// Service xử lý xuất báo cáo/dữ liệu ra file Excel (.xlsx) và nhập tồn kho hàng loạt từ file Excel
export class ExcelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reportsService: ReportsService,
    private readonly promotionsService: PromotionsService,
  ) {}

  // Xuất báo cáo tổng quan phân tích doanh thu ra file Excel
  async exportAnalytics(query: AnalyticsReportQueryDto): Promise<Buffer> {
    const data = await this.reportsService.analyticsOverview(query);
    // Trả về Buffer chứa nội dung file Excel báo cáo phân tích
    return buildAnalyticsWorkbook(data);
  }

  // Xuất danh sách đơn hàng ra file Excel theo bộ lọc trạng thái, ngày và phương thức thanh toán
  async exportOrders(
    user: UserInfo,
    filters: {
      status?: string;
      fromDate?: string;
      toDate?: string;
      paymentMethod?: string;
    },
  ): Promise<Buffer> {
    // Kiểm tra và chuẩn hóa các tham số lọc hợp lệ trước khi dựng truy vấn Prisma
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

    // Dựng file Excel đơn hàng (ẩn thông tin khách nếu là vendor) và trả về Buffer kết quả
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

  // Hàm nội bộ tải danh sách phẳng tất cả biến thể sản phẩm (màu/size/giá/tồn kho) theo phạm vi người dùng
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
    // Trả về mảng các dòng biến thể dùng để xuất Excel sản phẩm hoặc mẫu nhập kho
    return rows;
  }

  // Xuất danh sách toàn bộ biến thể sản phẩm ra file Excel
  async exportProducts(user: UserInfo): Promise<Buffer> {
    const rows = await this.loadVariantRows(user);
    // Trả về Buffer file Excel danh sách sản phẩm
    return buildProductsWorkbook(rows);
  }

  // Xuất file Excel mẫu nhập kho đã điền sẵn mã biến thể và tồn kho hiện tại
  async exportStockTemplate(user: UserInfo): Promise<Buffer> {
    const rows = await this.loadVariantRows(user);
    // Trả về Buffer file Excel biểu mẫu nhập kho
    return buildStockTemplateWorkbook(rows);
  }

  // Xuất danh sách chương trình khuyến mãi ra file Excel
  async exportPromotions(query: GetPromotionsQueryDto): Promise<Buffer> {
    const data = await this.promotionsService.listCampaigns(query);
    // Trả về Buffer file Excel danh sách khuyến mãi
    return buildPromotionsWorkbook(data.list);
  }

  // Đọc file Excel nhập kho, kiểm tra quyền sở hữu biến thể, cộng dồn tồn kho và ghi lịch sử kho
  async importStockFromExcel(buffer: Buffer, user: UserInfo) {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('File Excel không hợp lệ hoặc bị trống');
    }

    // Phân tích nội dung file Excel để tách các dòng hợp lệ, dòng bỏ qua và danh sách lỗi định dạng
    const { validRows, skippedZeroCount, errors } =
      await parseStockImportExcel(buffer);

    if (validRows.length === 0) {
      // Trả về kết quả không có dòng nào được nhập kèm danh sách lỗi (nếu có)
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

    // Kiểm tra từng dòng biến thể có tồn tại và thuộc quyền quản lý của vendor hay không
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

    // Thực hiện cộng tồn kho và ghi bản ghi StockMovement đồng bộ trong một transaction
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

    // Trả về báo cáo kết quả nhập kho (số dòng thành công, tổng số lượng đã cộng, số dòng bỏ qua và lỗi)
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
