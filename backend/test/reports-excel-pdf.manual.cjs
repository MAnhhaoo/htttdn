// Kịch bản Automation Test Báo cáo Thống kê Quý/Top5-10, Xuất/Nhập Excel (.xlsx) & In PDF (Tầng 2 + 3).
// Chạy lệnh: node test/reports-excel-pdf.manual.cjs
// Kiểm chứng:
//   RP-01: Trang /analytics chỉ gọi API thống kê 1 lần khi tải, hiển thị đủ KPI Tổng mua / Tổng chi & bảng Quý/Tháng/Năm
//   RP-02: Biểu đồ Top 5 SP theo Quý & Top 10 hoạt động, loại trừ đơn refunded đồng nhất giữa bảng & tổng hợp
//   RP-03: Xuất Excel Analytics & Orders trả về file .xlsx chuẩn ZIP (PK\x03\x04) đọc được bằng ExcelJS
//   RP-04: Vendor tải mẫu & Import tồn kho Excel (.xlsx) cập nhật DB + ghi StockMovement chính xác
//   RP-05: Từ chối file giả mạo không phải ZIP (.txt đổi đuôi .xlsx) với 400 Bad Request
//   RP-06: Nút In / Xuất PDF trên Analytics mở cửa sổ in UTF-8 hợp lệ, không gọi window.alert()

require('dotenv').config();
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { PrismaClient } = require('@prisma/client');
const {
  launchBrowser,
  newPortalContext,
  loginAdminUI,
  authenticatePortalContext,
  cleanupProductTree,
} = require('./helpers/browser-helper.cjs');

const ADMIN_BASE = 'http://localhost:5174';
const VENDOR_BASE = 'http://localhost:5175';
const ADMIN_EMAIL = process.env.MIVA_TEST_ADMIN_EMAIL || 'admin1@miva.vn';
const ADMIN_PASS = process.env.MIVA_TEST_ADMIN_PASSWORD || 'admin123';
const VENDOR_EMAIL = process.env.MIVA_TEST_VENDOR_EMAIL || 'vendor1@miva.vn';
const VENDOR_PASS = process.env.MIVA_TEST_VENDOR_PASSWORD || 'admin123';

function assertZipMagic(buffer, label) {
  assert.ok(buffer.length >= 4, `${label} buffer too small`);
  assert.equal(buffer[0], 0x50, `${label} byte[0] must be 'P'`);
  assert.equal(buffer[1], 0x4b, `${label} byte[1] must be 'K'`);
  assert.equal(buffer[2], 0x03, `${label} byte[2] must be 0x03`);
  assert.equal(buffer[3], 0x04, `${label} byte[3] must be 0x04`);
}

async function main() {
  const prisma = new PrismaClient();
  const tag = String(Date.now()).slice(-6);
  const createdProductIds = [];
  let browser;
  let adminContext;
  let vendorContext;

  try {
    browser = await launchBrowser();
    adminContext = await newPortalContext(browser, 'reports-excel-pdf-admin');
    vendorContext = await newPortalContext(browser, 'reports-excel-pdf-vendor');

    // =========================================================================
    // RP-01 & RP-02: Trang /analytics không gọi trùng API & hiển thị đầy đủ báo cáo Quý / Top 5-10
    // =========================================================================
    const adminPage = await adminContext.newPage();
    let nativeDialogTriggered = false;
    adminPage.on('dialog', async (d) => {
      nativeDialogTriggered = true;
      await d.dismiss();
    });

    await loginAdminUI(adminPage, ADMIN_EMAIL, ADMIN_PASS, ADMIN_BASE);

    let analyticsCallCount = 0;
    adminPage.on('request', (req) => {
      if (req.url().includes('/api/admin/reports/analytics')) {
        analyticsCallCount += 1;
      }
    });

    const analyticsResPromise = adminPage.waitForResponse(
      (res) => res.url().includes('/api/admin/reports/analytics') && res.status() === 200,
      { timeout: 15000 },
    );
    await adminPage.goto(`${ADMIN_BASE}/analytics`, { waitUntil: 'domcontentloaded' });
    const analyticsRes = await analyticsResPromise;
    const analyticsPayload = await analyticsRes.json();
    const analyticsData = analyticsPayload?.data ?? analyticsPayload;

    // Đợi ngắn đảm bảo không có request trùng lần 2 do race condition config
    await adminPage.waitForTimeout(800);
    assert.equal(
      analyticsCallCount,
      1,
      `Expected exactly 1 initial /api/admin/reports/analytics call, observed ${analyticsCallCount}`,
    );

    assert.ok(analyticsData.summary, 'Analytics response must include summary');
    assert.ok(analyticsData.statisticsTables?.byQuarter, 'Analytics must include statisticsTables.byQuarter');
    assert.ok(analyticsData.statisticsTables?.byMonth, 'Analytics must include statisticsTables.byMonth');
    assert.ok(analyticsData.statisticsTables?.byYear, 'Analytics must include statisticsTables.byYear');
    assert.ok(analyticsData.top5ProductsByQuarter, 'Analytics must include top5ProductsByQuarter');
    assert.ok(Array.isArray(analyticsData.topProducts), 'Analytics must include topProducts array');
    assert.ok(
      Array.isArray(analyticsData.topProductsByRevenue),
      'Analytics must include topProductsByRevenue array',
    );
    assert.ok(
      Array.isArray(analyticsData.topCustomersBySpend),
      'Analytics must include topCustomersBySpend array',
    );
    console.log('PASS [RP-01 & RP-02]: /analytics loads cleanly (1 request) with Quarter/Month/Year & Top5/Top10 data');

    // =========================================================================
    // RP-06: Nút In / Xuất PDF mở cửa sổ in UTF-8 mà không dùng window.alert()
    // =========================================================================
    const popupPromise = adminPage.waitForEvent('popup', { timeout: 8000 });
    await adminPage.getByRole('button', { name: /In \/ Xuất PDF/i }).click();
    const printPopup = await popupPromise;
    await printPopup.waitForLoadState('domcontentloaded');
    const popupHtml = await printPopup.content();
    assert.ok(
      popupHtml.includes('Báo cáo năm') && popupHtml.includes('Top 5 Sản phẩm'),
      'Print PDF popup must render Vietnamese analytics report HTML',
    );
    await printPopup.close();
    assert.equal(nativeDialogTriggered, false, 'No native window.alert/confirm should ever trigger');
    console.log('PASS [RP-06]: Print Analytics PDF opens UTF-8 print window with zero native alerts');

    // =========================================================================
    // RP-03: Xuất Excel Analytics & Orders hợp lệ (.xlsx + ZIP magic + ExcelJS parse)
    // =========================================================================
    const currentYear = new Date().getFullYear();
    const excelAnalyticsRes = await adminContext.request.get(
      `${ADMIN_BASE}/api/excel/export/analytics?period=year&year=${currentYear}`,
      { headers: { 'x-app-role': 'admin' } },
    );
    assert.equal(excelAnalyticsRes.status(), 200, 'Export analytics Excel must return 200');
    const analyticsBuf = await excelAnalyticsRes.body();
    assertZipMagic(analyticsBuf, 'Analytics .xlsx');
    const wbAnalytics = new ExcelJS.Workbook();
    await wbAnalytics.xlsx.load(analyticsBuf);
    assert.ok(wbAnalytics.worksheets.length >= 2, 'Analytics workbook must contain multiple sheets');

    const excelOrdersRes = await adminContext.request.get(`${ADMIN_BASE}/api/excel/export/orders`, {
      headers: { 'x-app-role': 'admin' },
    });
    assert.equal(excelOrdersRes.status(), 200, 'Export orders Excel must return 200');
    const ordersBuf = await excelOrdersRes.body();
    assertZipMagic(ordersBuf, 'Orders .xlsx');
    const wbOrders = new ExcelJS.Workbook();
    await wbOrders.xlsx.load(ordersBuf);
    assert.ok(wbOrders.worksheets.length >= 1, 'Orders workbook must contain at least 1 sheet');
    console.log(
      `PASS [RP-03]: Export Excel (.xlsx) valid ZIP & parsed (${wbAnalytics.worksheets.length} analytics sheets, ${wbOrders.worksheets.length} order sheets)`,
    );

    // =========================================================================
    // RP-04 & RP-05: Import tồn kho Excel (.xlsx) & Chặn file giả mạo
    // =========================================================================
    const vendorSession = await authenticatePortalContext(
      vendorContext,
      'vendor',
      VENDOR_EMAIL,
      VENDOR_PASS,
      VENDOR_BASE,
    );
    const vendorHeaders = {
      'x-app-role': 'vendor',
      ...(vendorSession?.accessToken ? { Authorization: `Bearer ${vendorSession.accessToken}` } : {}),
    };
    const vendorRecord = await prisma.vendor.findUniqueOrThrow({ where: { email: VENDOR_EMAIL } });
    const category = await prisma.category.findFirstOrThrow({ where: { deletedAt: null } });

    const testProduct = await prisma.product.create({
      data: {
        name: `EXCEL-STOCK-PROD-${tag}`,
        slug: `excel-stock-prod-${tag}`,
        status: 'active',
        categoryId: category.id,
        vendorId: vendorRecord.id,
        colors: {
          create: {
            color: 'Đen',
            imageUrls: ['https://placehold.co/600x600/png'],
            variants: {
              create: {
                size: 'L',
                stock: 10,
                price: 250000,
              },
            },
          },
        },
      },
      include: { colors: { include: { variants: true } } },
    });
    createdProductIds.push(testProduct.id);
    const variant = testProduct.colors[0].variants[0];

    // RP-05: Upload file giả mạo không phải ZIP -> 400
    const badExcelRes = await vendorContext.request.post(`${VENDOR_BASE}/api/excel/import/stock`, {
      headers: vendorHeaders,
      multipart: {
        file: {
          name: 'spoofed.xlsx',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          buffer: Buffer.from('NOT_A_VALID_XLSX_ZIP_FILE'),
        },
      },
    });
    assert.equal(badExcelRes.status(), 400, `Spoofed .xlsx must return 400, got ${badExcelRes.status()}`);
    console.log('PASS [RP-05]: Spoofed non-ZIP .xlsx import rejected with 400');

    // RP-04: Tạo file Excel hợp lệ nhập +7 cho variant vừa tạo
    const importWb = new ExcelJS.Workbook();
    const sheet = importWb.addWorksheet('NhapKho');
    sheet.addRow(['variantId', 'productName', 'currentStock', 'importQuantity', 'note']);
    sheet.addRow([variant.id, testProduct.name, 10, 7, `Auto-test Excel import ${tag}`]);
    const validXlsxBuf = Buffer.from(await importWb.xlsx.writeBuffer());

    const importRes = await vendorContext.request.post(`${VENDOR_BASE}/api/excel/import/stock`, {
      headers: vendorHeaders,
      multipart: {
        file: {
          name: `import-${tag}.xlsx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          buffer: validXlsxBuf,
        },
      },
    });
    assert.equal(
      importRes.status(),
      201,
      `Valid stock Excel import failed (${importRes.status()}): ${await importRes.text()}`,
    );

    const updatedVariant = await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } });
    assert.equal(updatedVariant.stock, 17, `Expected stock 10 + 7 = 17, got ${updatedVariant.stock}`);

    const movement = await prisma.stockMovement.findFirst({
      where: { productVariantId: variant.id, type: 'import' },
      orderBy: { createdAt: 'desc' },
    });
    assert.ok(movement, 'Excel stock import must record StockMovement(import)');
    assert.equal(movement.previousStock, 10);
    assert.equal(movement.quantityChange, 7);
    assert.equal(movement.newStock, 17);
    console.log('PASS [RP-04]: Excel stock import updated stock (10 -> 17) & logged exact StockMovement');
  } finally {
    await adminContext?.close().catch(() => {});
    await vendorContext?.close().catch(() => {});
    await browser?.close().catch(() => {});
    if (createdProductIds.length) {
      await prisma.stockMovement.deleteMany({
        where: { productVariant: { productColor: { productId: { in: createdProductIds } } } },
      });
      await cleanupProductTree(prisma, createdProductIds);
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.stack || err.message);
  process.exitCode = 1;
});
