import ExcelJS from 'exceljs';
import {
  buildAnalyticsWorkbook,
  buildStockTemplateWorkbook,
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
      'TopGianHang',
      'TheoNhanVien',
      'TheoSanPham',
    ]);
    const overviewSheet = wb.getWorksheet('TongQuan');
    const overviewTexts = overviewSheet
      ?.getSheetValues()
      .flat()
      .filter((v): v is string => typeof v === 'string');
    expect(
      overviewTexts?.some((t) => t.includes('MIVA FASHION — BÁO CÁO THỐNG KÊ')),
    ).toBe(true);
    expect(
      overviewTexts?.some((t) => t.includes('2. THỐNG KÊ THEO QUÝ NĂM 2026')),
    ).toBe(true);
    expect(
      overviewTexts?.some((t) =>
        t.includes('3. TOP 5 SẢN PHẨM — TỔNG TIỀN THEO QUÝ NĂM 2026'),
      ),
    ).toBe(true);
    expect(
      overviewTexts?.some((t) =>
        t.includes('4. TOP 10 KHÁCH HÀNG THEO TỔNG CHI TIÊU & TỔNG MUA'),
      ),
    ).toBe(true);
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
});
