import ExcelJS from 'exceljs';
import {
  buildAnalyticsWorkbook,
  buildStockTemplateWorkbook,
  buildTopProductsPeriodWorkbook,
} from './excel-export.helper';
import { parseStockImportExcel } from './excel-import.helper';

describe('Excel Import/Export Helpers', () => {
  it('generates multi-sheet analytics workbook with Top5SP_TheoQuy and TopKhachHang', async () => {
    const buffer = await buildAnalyticsWorkbook({
      year: 2026,
      period: 'month',
      summary: {
        totalGmv: 15_000_000,
        totalCustomerSpend: 15_000_000,
        totalItemsPurchased: 42,
        totalCashIn: 14_000_000,
        totalAdminRevenue: 1_500_000,
        orderTaxRevenue: 1_000_000,
        vendorFeeRevenue: 500_000,
        totalOrdersCount: 20,
        completedOrdersCount: 18,
        cancelledOrdersCount: 2,
        conversionRate: 90,
      },
      top5ProductsByQuarter: {
        year: 2026,
        products: [
          {
            rank: 1,
            productName: 'Áo sơ mi Linen',
            category: 'Áo',
            q1: 2_000_000,
            q2: 3_000_000,
            q3: 1_500_000,
            q4: 2_500_000,
            totalRevenue: 9_000_000,
            totalQuantity: 15,
          },
        ],
      },
      topCustomersBySpend: [
        {
          name: 'Nguyễn Văn A',
          email: 'a@test.com',
          orderCount: 5,
          totalItemsPurchased: 12,
          totalSpend: 4_500_000,
        },
      ],
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheetNames = wb.worksheets.map((s) => s.name);
    expect(sheetNames).toEqual([
      'TongQuan',
      'TheoThang',
      'TheoQuy',
      'TheoNam',
      'Top5SP_TheoQuy',
      'TopKhachHang',
    ]);
  });

  it('round-trips stock import template and validates valid/invalid rows cleanly', async () => {
    const validVariantId = '11111111-1111-4111-8111-111111111111';
    const templateBuffer = await buildStockTemplateWorkbook([
      {
        variantId: validVariantId,
        productName: 'Váy lụa',
        categoryName: 'Váy',
        vendorName: 'Shop A',
        color: 'Đen',
        size: 'M',
        price: 500_000,
        stock: 10,
        status: 'active',
      },
    ]);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(templateBuffer as unknown as ArrayBuffer);
    const sheet = wb.worksheets[0];
    // Row 2: update valid quantity
    sheet.getRow(2).getCell(6).value = 25;
    sheet.getRow(2).getCell(7).value = 'Nhập lô tháng 12';
    // Row 3: invalid UUID row
    sheet.addRow(['not-a-uuid', 'Bad Row', 'Trắng', 'L', 0, 5, '']);
    // Row 4: zero quantity row (should be skipped)
    sheet.addRow([
      '22222222-2222-4222-8222-222222222222',
      'Skip Row',
      'Đỏ',
      'S',
      3,
      0,
      '',
    ]);

    const modifiedBuffer = Buffer.from(await wb.xlsx.writeBuffer());
    const parsed = await parseStockImportExcel(modifiedBuffer);

    expect(parsed.validRows).toEqual([
      {
        rowNumber: 2,
        variantId: validVariantId,
        importQuantity: 25,
        note: 'Nhập lô tháng 12',
      },
    ]);
    expect(parsed.skippedZeroCount).toBe(1);
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0].rowNumber).toBe(3);
  });

  it('builds 2-sheet top products period workbook (DoanhThu_TheoKy & SoLuong_TheoKy) with optional productId filter', async () => {
    const sampleReport = {
      granularity: 'quarter' as const,
      year: 2026,
      limit: 5,
      buckets: [
        { key: 'Q1', label: 'Q1' },
        { key: 'Q2', label: 'Q2' },
        { key: 'Q3', label: 'Q3' },
        { key: 'Q4', label: 'Q4' },
      ],
      products: [
        {
          rank: 1,
          productId: 'p-1',
          productName: 'Áo Sơ Mi Lụa',
          category: 'Áo',
          totalQuantity: 10,
          totalRevenue: 3_500_000,
          revenueByBucket: {
            Q1: 1_000_000,
            Q2: 500_000,
            Q3: 1_500_000,
            Q4: 500_000,
          },
          quantityByBucket: { Q1: 3, Q2: 1, Q3: 4, Q4: 2 },
        },
        {
          rank: 2,
          productId: 'p-2',
          productName: 'Quần Tây Suông',
          category: 'Quần',
          totalQuantity: 5,
          totalRevenue: 2_000_000,
          revenueByBucket: {
            Q1: 400_000,
            Q2: 800_000,
            Q3: 400_000,
            Q4: 400_000,
          },
          quantityByBucket: { Q1: 1, Q2: 2, Q3: 1, Q4: 1 },
        },
      ],
    };

    const fullBuf = await buildTopProductsPeriodWorkbook(sampleReport);
    const wbFull = new ExcelJS.Workbook();
    await wbFull.xlsx.load(fullBuf as unknown as ArrayBuffer);
    expect(wbFull.worksheets.map((s) => s.name)).toEqual([
      'DoanhThu_TheoKy',
      'SoLuong_TheoKy',
    ]);
    // Header + 2 products + 1 TỔNG CỘNG row = 4 rows
    expect(wbFull.getWorksheet('DoanhThu_TheoKy')?.rowCount).toBe(4);
    expect(wbFull.getWorksheet('SoLuong_TheoKy')?.rowCount).toBe(4);

    // Single product filter
    const filteredBuf = await buildTopProductsPeriodWorkbook(
      sampleReport,
      'p-1',
    );
    const wbFiltered = new ExcelJS.Workbook();
    await wbFiltered.xlsx.load(filteredBuf as unknown as ArrayBuffer);
    // Header + 1 product + 1 TỔNG CỘNG row = 3 rows
    expect(wbFiltered.getWorksheet('DoanhThu_TheoKy')?.rowCount).toBe(3);
  });
});
