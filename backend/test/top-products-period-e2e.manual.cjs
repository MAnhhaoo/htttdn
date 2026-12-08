// Kịch bản Automation Test E2E — Thống Kê Sản Phẩm Theo Tháng / Quý / Năm & Xuất Excel (Admin + Vendor).
// Chạy lệnh: node test/top-products-period-e2e.manual.cjs
// Hoặc qua runner: node test/run-all-automation.cjs --filter=top-products-period [--demo]
//
// Kiểm chứng đầy đủ 5 nhóm nghiệp vụ (Tầng 2 API + Tầng 3 Trình duyệt 2 Cổng + PostgreSQL Fixtures):
//   TP-01: API Admin Toàn sàn — Thống kê Quý / Tháng / Năm, xếp hạng Top 5 theo số lượng bán,
//          tính đúng doanh thu thuần sau giảm giá, loại trừ đơn refunded & đơn chưa giao (pending).
//   TP-02: Cô lập dữ liệu & Bảo mật RBAC — Vendor chỉ thấy sản phẩm của gian hàng mình (0 rò rỉ Shop khác),
//          chặn chéo 403 giữa API Admin và API Vendor.
//   TP-03: Xuất Excel (.xlsx) 2 sheet (DoanhThu_TheoKy & SoLuong_TheoKy) chuẩn ZIP (PK\x03\x04),
//          đọc xác minh bằng ExcelJS cả chế độ Toàn bộ Top 5 lẫn lọc 1 sản phẩm (productId).
//   TP-04: Giao diện Admin (:5174/analytics -> tab Xếp hạng) — Chuyển Tháng/Quý/Năm, đổi Năm,
//          bấm dòng sản phẩm đồng bộ 2 thẻ KPI + biểu đồ phải, bấm Xem tất cả & bấm Xuất Excel.
//   TP-05: Giao diện Vendor (:5175/dashboard) — Xác nhận chỉ hiển thị sản phẩm của Shop mình,
//          lọc bằng dropdown sản phẩm cập nhật KPI/biểu đồ & bấm Xuất Excel thành công không lỗi JS.

require('dotenv').config();
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { PrismaClient } = require('@prisma/client');
const {
  launchBrowser,
  newPortalContext,
  authenticatePortalContext,
  cleanupProductTree,
} = require('./helpers/browser-helper.cjs');

const ADMIN_BASE = 'http://localhost:5174';
const VENDOR_BASE = 'http://localhost:5175';
const ADMIN_EMAIL = process.env.MIVA_TEST_ADMIN_EMAIL || 'admin1@miva.vn';
const ADMIN_PASS = process.env.MIVA_TEST_ADMIN_PASSWORD || 'admin123';
const VENDOR_EMAIL = process.env.MIVA_TEST_VENDOR_EMAIL || 'vendor1@miva.vn';
const VENDOR_PASS = process.env.MIVA_TEST_VENDOR_PASSWORD || 'admin123';

// Dùng năm kiểm thử tách biệt (nằm trong dải hợp lệ 2020..2035 của DTO) để số liệu Top 5 chính xác 100%
const TEST_YEAR = 2031;

function assertZipMagic(buffer, label) {
  assert.ok(buffer.length >= 4, `${label} buffer too small`);
  assert.equal(buffer[0], 0x50, `${label} byte[0] must be 'P'`);
  assert.equal(buffer[1], 0x4b, `${label} byte[1] must be 'K'`);
  assert.equal(buffer[2], 0x03, `${label} byte[2] must be 0x03`);
  assert.equal(buffer[3], 0x04, `${label} byte[3] must be 0x04`);
}

async function unwrapJson(res) {
  const payload = await res.json();
  return payload?.data ?? payload;
}

async function createProductFixture(prisma, { name, slug, categoryId, vendorId, price }) {
  return prisma.product.create({
    data: {
      name,
      slug,
      status: 'active',
      categoryId,
      vendorId,
      colors: {
        create: {
          color: 'Xanh Rừng',
          imageUrls: ['https://placehold.co/600x600/png'],
          variants: {
            create: {
              size: 'M',
              stock: 50,
              price,
            },
          },
        },
      },
    },
    include: { colors: { include: { variants: true } } },
  });
}

async function createOrderFixture(
  prisma,
  {
    orderCode,
    clientId,
    vendorId,
    variant,
    productName,
    quantity,
    unitPrice,
    discountAmount = 0,
    orderStatus = 'completed',
    paymentStatus = 'paid',
    createdAt,
  },
) {
  const subtotal = unitPrice * quantity;
  const total = Math.max(0, subtotal - discountAmount);
  return prisma.order.create({
    data: {
      orderCode,
      clientId,
      vendorId,
      subtotalAmount: subtotal,
      discountAmount,
      voucherDiscount: discountAmount,
      totalAmount: total,
      status: orderStatus,
      fulfillmentStatus: orderStatus === 'completed' ? 'delivered' : 'pending',
      receiverName: 'Khách Kiểm Thử Quý',
      receiverPhone: '0909123456',
      shippingAddress: '123 Đường Kiểm Thử, Quận 1, TP.HCM',
      createdAt,
      details: {
        create: {
          productVariantId: variant.id,
          quantity,
          price: unitPrice,
          productName,
          colorName: 'Xanh Rừng',
          sizeName: 'M',
        },
      },
      payment: {
        create: {
          method: 'cod',
          amount: total,
          status: paymentStatus,
          paidAt: paymentStatus === 'paid' ? createdAt : null,
          createdAt,
        },
      },
    },
  });
}

async function main() {
  const prisma = new PrismaClient();
  const tag = String(Date.now()).slice(-6);
  const createdOrderIds = [];
  const createdProductIds = [];
  const createdVendorIds = [];
  const createdClientIds = [];

  let browser;
  let adminContext;
  let vendorContext;
  const browserErrors = [];

  try {
    // =========================================================================
    // 0. KHỞI TẠO FIXTURE CÔ LẬP TRONG NĂM 2031 (TỰ DỌN SẠCH TRONG FINALLY)
    // =========================================================================
    const vendor1 = await prisma.vendor.findUniqueOrThrow({ where: { email: VENDOR_EMAIL } });
    const category = await prisma.category.findFirstOrThrow({ where: { deletedAt: null } });

    const vendor2 = await prisma.vendor.create({
      data: {
        fullName: `Đối tác Kỳ ${tag}`,
        storeName: `Shop Phụ Kiểm Thử ${tag}`,
        email: `test-period-v2-${tag}@miva.vn`,
        password: vendor1.password,
        status: 'active',
        approvalStatus: 'approved',
      },
    });
    createdVendorIds.push(vendor2.id);

    const testClient = await prisma.client.create({
      data: {
        fullName: `Khách Thống Kê ${tag}`,
        email: `test-period-client-${tag}@miva.vn`,
        password: vendor1.password,
        phone: '0909000111',
        status: 'active',
      },
    });
    createdClientIds.push(testClient.id);

    const prodAName = `TEST-PERIOD-A-${tag}`;
    const prodBName = `TEST-PERIOD-B-${tag}`;
    const prodV2Name = `TEST-PERIOD-V2-${tag}`;
    const prodExclName = `TEST-PERIOD-EXCL-${tag}`;

    const prodA = await createProductFixture(prisma, {
      name: prodAName,
      slug: `test-period-a-${tag}`,
      categoryId: category.id,
      vendorId: vendor1.id,
      price: 300000,
    });
    const prodB = await createProductFixture(prisma, {
      name: prodBName,
      slug: `test-period-b-${tag}`,
      categoryId: category.id,
      vendorId: vendor1.id,
      price: 400000,
    });
    const prodV2 = await createProductFixture(prisma, {
      name: prodV2Name,
      slug: `test-period-v2-${tag}`,
      categoryId: category.id,
      vendorId: vendor2.id,
      price: 200000,
    });
    const prodExcl = await createProductFixture(prisma, {
      name: prodExclName,
      slug: `test-period-excl-${tag}`,
      categoryId: category.id,
      vendorId: vendor1.id,
      price: 500000,
    });
    createdProductIds.push(prodA.id, prodB.id, prodV2.id, prodExcl.id);

    // Đơn 1: PROD-A (Vendor 1) — Q1 / T2: SL 4, đơn giá 300k, giảm 0 -> thuần 1.200.000₫
    const ord1 = await createOrderFixture(prisma, {
      orderCode: `TP-Q1-${tag}`,
      clientId: testClient.id,
      vendorId: vendor1.id,
      variant: prodA.colors[0].variants[0],
      productName: prodAName,
      quantity: 4,
      unitPrice: 300000,
      discountAmount: 0,
      createdAt: new Date(TEST_YEAR, 1, 15, 10, 0, 0),
    });
    // Đơn 2: PROD-A (Vendor 1) — Q3 / T8: SL 6, đơn giá 300k = 1.800k, giảm 180k (10%) -> thuần 1.620.000₫
    // => Tổng PROD-A: SL 10, Doanh thu thuần 2.820.000₫
    const ord2 = await createOrderFixture(prisma, {
      orderCode: `TP-Q3-${tag}`,
      clientId: testClient.id,
      vendorId: vendor1.id,
      variant: prodA.colors[0].variants[0],
      productName: prodAName,
      quantity: 6,
      unitPrice: 300000,
      discountAmount: 180000,
      createdAt: new Date(TEST_YEAR, 7, 20, 14, 0, 0),
    });
    // Đơn 3: PROD-B (Vendor 1) — Q2 / T5: SL 6, đơn giá 400k -> thuần 2.400.000₫
    const ord3 = await createOrderFixture(prisma, {
      orderCode: `TP-Q2-${tag}`,
      clientId: testClient.id,
      vendorId: vendor1.id,
      variant: prodB.colors[0].variants[0],
      productName: prodBName,
      quantity: 6,
      unitPrice: 400000,
      discountAmount: 0,
      createdAt: new Date(TEST_YEAR, 4, 10, 9, 0, 0),
    });
    // Đơn 4: PROD-V2 (Vendor 2) — Q4 / T11: SL 15, đơn giá 200k -> thuần 3.000.000₫
    const ord4 = await createOrderFixture(prisma, {
      orderCode: `TP-Q4-${tag}`,
      clientId: testClient.id,
      vendorId: vendor2.id,
      variant: prodV2.colors[0].variants[0],
      productName: prodV2Name,
      quantity: 15,
      unitPrice: 200000,
      discountAmount: 0,
      createdAt: new Date(TEST_YEAR, 10, 12, 16, 0, 0),
    });
    // Đơn 5 (BỊ LOẠI): completed nhưng payment = refunded (SL 50)
    const ordRefunded = await createOrderFixture(prisma, {
      orderCode: `TP-REF-${tag}`,
      clientId: testClient.id,
      vendorId: vendor1.id,
      variant: prodExcl.colors[0].variants[0],
      productName: prodExclName,
      quantity: 50,
      unitPrice: 500000,
      orderStatus: 'completed',
      paymentStatus: 'refunded',
      createdAt: new Date(TEST_YEAR, 2, 5, 11, 0, 0),
    });
    // Đơn 6 (BỊ LOẠI): status = pending chưa giao (SL 40)
    const ordPending = await createOrderFixture(prisma, {
      orderCode: `TP-PND-${tag}`,
      clientId: testClient.id,
      vendorId: vendor1.id,
      variant: prodExcl.colors[0].variants[0],
      productName: prodExclName,
      quantity: 40,
      unitPrice: 500000,
      orderStatus: 'pending',
      paymentStatus: 'pending',
      createdAt: new Date(TEST_YEAR, 3, 5, 11, 0, 0),
    });
    createdOrderIds.push(ord1.id, ord2.id, ord3.id, ord4.id, ordRefunded.id, ordPending.id);

    browser = await launchBrowser();
    adminContext = await newPortalContext(browser, 'top-products-period-admin');
    vendorContext = await newPortalContext(browser, 'top-products-period-vendor');

    const adminSession = await authenticatePortalContext(
      adminContext,
      'admin',
      ADMIN_EMAIL,
      ADMIN_PASS,
      ADMIN_BASE,
    );
    const vendorSession = await authenticatePortalContext(
      vendorContext,
      'vendor',
      VENDOR_EMAIL,
      VENDOR_PASS,
      VENDOR_BASE,
    );
    const adminHeaders = {
      'x-app-role': 'admin',
      ...(adminSession?.accessToken ? { Authorization: `Bearer ${adminSession.accessToken}` } : {}),
    };
    const vendorHeaders = {
      'x-app-role': 'vendor',
      ...(vendorSession?.accessToken ? { Authorization: `Bearer ${vendorSession.accessToken}` } : {}),
    };

    // =========================================================================
    // TP-01: API Admin Toàn sàn — Quarter / Month / Year + Doanh thu thuần + Loại đơn hoàn/pending
    // =========================================================================
    const adminQuarterRes = await adminContext.request.get(
      `${ADMIN_BASE}/api/admin/reports/top-products-period?granularity=quarter&year=${TEST_YEAR}&limit=5`,
      { headers: adminHeaders },
    );
    assert.equal(adminQuarterRes.status(), 200, 'Admin quarter API must return 200');
    const adminQuarterPayload = await adminQuarterRes.json();
    const adminQuarter = adminQuarterPayload?.data ?? adminQuarterPayload;

    assert.deepEqual(
      adminQuarter.buckets.map((b) => b.key),
      ['Q1', 'Q2', 'Q3', 'Q4'],
    );
    assert.equal(adminQuarter.products.length, 3, 'Must return exactly 3 completed paid products in 2031');
    assert.equal(
      adminQuarter.products.some((p) => p.productId === prodExcl.id),
      false,
      'Refunded and pending orders must be excluded',
    );
    // Thứ tự xếp hạng theo Số lượng bán giảm dần: PROD-V2 (15) -> PROD-A (10) -> PROD-B (6)
    assert.deepEqual(
      adminQuarter.products.map((p) => [p.rank, p.productName, p.totalQuantity, p.totalRevenue]),
      [
        [1, prodV2Name, 15, 3000000],
        [2, prodAName, 10, 2820000],
        [3, prodBName, 6, 2400000],
      ],
    );
    assert.deepEqual(adminQuarter.products[1].revenueByBucket, {
      Q1: 1200000,
      Q2: 0,
      Q3: 1620000,
      Q4: 0,
    });
    assert.deepEqual(adminQuarter.products[1].quantityByBucket, {
      Q1: 4,
      Q2: 0,
      Q3: 6,
      Q4: 0,
    });
    assert.deepEqual(adminQuarter.totals, { totalQuantity: 31, totalRevenue: 8220000 });

    const adminMonthRes = await adminContext.request.get(
      `${ADMIN_BASE}/api/admin/reports/top-products-period?granularity=month&year=${TEST_YEAR}&limit=5`,
      { headers: adminHeaders },
    );
    assert.equal(adminMonthRes.status(), 200);
    const adminMonth = await unwrapJson(adminMonthRes);
    assert.equal(adminMonth.buckets.length, 12, 'Monthly granularity must return 12 buckets T1..T12');
    const monthProdA = adminMonth.products.find((p) => p.productId === prodA.id);
    assert.equal(monthProdA.quantityByBucket.T2, 4);
    assert.equal(monthProdA.revenueByBucket.T2, 1200000);
    assert.equal(monthProdA.quantityByBucket.T8, 6);
    assert.equal(monthProdA.revenueByBucket.T8, 1620000);

    const adminYearRes = await adminContext.request.get(
      `${ADMIN_BASE}/api/admin/reports/top-products-period?granularity=year&limit=5`,
      { headers: adminHeaders },
    );
    assert.equal(adminYearRes.status(), 200);
    const adminYear = await unwrapJson(adminYearRes);
    assert.ok(
      adminYear.buckets.some((b) => b.key === String(TEST_YEAR)),
      `Year granularity must include bucket ${TEST_YEAR}`,
    );
    console.log(
      'PASS [TP-01]: Admin API returns exact Quarter/Month/Year metrics, net revenue after discount, and excludes refunded/pending orders',
    );

    // =========================================================================
    // TP-02: Cô lập dữ liệu Vendor & Bảo mật RBAC 403
    // =========================================================================
    const vendorQuarterRes = await vendorContext.request.get(
      `${VENDOR_BASE}/api/vendor/reports/top-products-period?granularity=quarter&year=${TEST_YEAR}&limit=5`,
      { headers: vendorHeaders },
    );
    assert.equal(vendorQuarterRes.status(), 200, 'Vendor quarter API must return 200');
    const vendorQuarter = await unwrapJson(vendorQuarterRes);

    assert.equal(vendorQuarter.products.length, 2, 'Vendor 1 must only see its own 2 products in 2031');
    assert.equal(
      vendorQuarter.products.some((p) => p.productId === prodV2.id),
      false,
      'Vendor 1 must NEVER see Vendor 2 products',
    );
    assert.deepEqual(
      vendorQuarter.products.map((p) => [p.rank, p.productName, p.totalQuantity, p.totalRevenue]),
      [
        [1, prodAName, 10, 2820000],
        [2, prodBName, 6, 2400000],
      ],
    );
    assert.deepEqual(vendorQuarter.totals, { totalQuantity: 16, totalRevenue: 5220000 });

    // RBAC cross-role block
    const vendorCallingAdmin = await vendorContext.request.get(
      `${ADMIN_BASE}/api/admin/reports/top-products-period?granularity=quarter&year=${TEST_YEAR}`,
      { headers: vendorHeaders },
    );
    assert.equal(vendorCallingAdmin.status(), 403, 'Vendor calling Admin endpoint must receive 403');

    const adminCallingVendor = await adminContext.request.get(
      `${VENDOR_BASE}/api/vendor/reports/top-products-period?granularity=quarter&year=${TEST_YEAR}`,
      { headers: adminHeaders },
    );
    assert.equal(adminCallingVendor.status(), 403, 'Admin calling Vendor endpoint must receive 403');
    console.log(
      'PASS [TP-02]: Vendor endpoint strictly isolates vendorId (0 cross-shop leakage) and enforces 403 RBAC',
    );

    // =========================================================================
    // TP-03: Xuất Excel (.xlsx) 2 sheet + lọc productId cho Admin & Vendor
    // =========================================================================
    const adminXlsxRes = await adminContext.request.get(
      `${ADMIN_BASE}/api/excel/export/top-products-period?granularity=quarter&year=${TEST_YEAR}&limit=5`,
      { headers: adminHeaders },
    );
    assert.equal(adminXlsxRes.status(), 200);
    const adminXlsxBuf = await adminXlsxRes.body();
    assertZipMagic(adminXlsxBuf, 'Admin TopProducts .xlsx');

    const adminWb = new ExcelJS.Workbook();
    await adminWb.xlsx.load(adminXlsxBuf);
    assert.deepEqual(
      adminWb.worksheets.map((s) => s.name),
      ['DoanhThu_TheoKy', 'SoLuong_TheoKy'],
    );
    const revSheet = adminWb.getWorksheet('DoanhThu_TheoKy');
    const qtySheet = adminWb.getWorksheet('SoLuong_TheoKy');
    // 1 header + 3 products + 1 TỔNG CỘNG = 5 rows
    assert.equal(revSheet.rowCount, 5);
    assert.equal(qtySheet.rowCount, 5);
    assert.equal(revSheet.getRow(5).getCell(2).value, 'TỔNG CỘNG');
    assert.equal(revSheet.getRow(5).getCell(4).value, 31);
    assert.equal(revSheet.getRow(5).getCell(9).value, 8220000);

    // Vendor xuất Excel chế độ Tháng có lọc 1 sản phẩm (PROD-A)
    const vendorXlsxRes = await vendorContext.request.get(
      `${VENDOR_BASE}/api/excel/export/top-products-period?granularity=month&year=${TEST_YEAR}&limit=5&productId=${prodA.id}`,
      { headers: vendorHeaders },
    );
    assert.equal(vendorXlsxRes.status(), 200);
    const vendorXlsxBuf = await vendorXlsxRes.body();
    assertZipMagic(vendorXlsxBuf, 'Vendor TopProducts Filtered .xlsx');

    const vendorWb = new ExcelJS.Workbook();
    await vendorWb.xlsx.load(vendorXlsxBuf);
    assert.deepEqual(
      vendorWb.worksheets.map((s) => s.name),
      ['DoanhThu_TheoKy', 'SoLuong_TheoKy'],
    );
    const vRevSheet = vendorWb.getWorksheet('DoanhThu_TheoKy');
    // 1 header + 1 sản phẩm đã lọc + 1 TỔNG CỘNG = 3 rows
    assert.equal(vRevSheet.rowCount, 3);
    assert.equal(vRevSheet.getRow(2).getCell(2).value, prodAName);
    assert.equal(vRevSheet.getRow(2).getCell(4).value, 10);
    // Cột 1..4 là Hạng, SP, Loại, Đã bán; cột 5..16 là T1..T12; cột 17 là Tổng cộng
    assert.equal(vRevSheet.getRow(2).getCell(17).value, 2820000);
    console.log(
      'PASS [TP-03]: Excel export (.xlsx) produces valid 2-sheet workbooks for Admin (all Top 5) and Vendor (single-product monthly filter)',
    );

    // =========================================================================
    // TP-04: Trình duyệt Admin (:5174/analytics -> Tab Xếp hạng) — Tương tác UI đầy đủ
    // =========================================================================
    const adminPage = await adminContext.newPage();
    adminPage.on('pageerror', (err) => browserErrors.push(`Admin: ${err.message}`));
    let nativeDialog = false;
    adminPage.on('dialog', async (d) => {
      nativeDialog = true;
      await d.dismiss();
    });

    await adminPage.goto(`${ADMIN_BASE}/analytics`, { waitUntil: 'domcontentloaded' });

    const adminPeriodLoad = adminPage.waitForResponse(
      (res) =>
        res.url().includes('/api/admin/reports/top-products-period') && res.status() === 200,
      { timeout: 15000 },
    );
    await adminPage.getByRole('button', { name: /Xếp hạng Top 5 \/ Top 10/i }).click();
    await adminPeriodLoad;

    await adminPage
      .getByRole('heading', { name: 'Thống Kê Sản Phẩm Theo Quý', exact: true })
      .waitFor();
    await adminPage.getByText('Toàn sàn MIVA', { exact: true }).waitFor();

    // Đổi năm sang 2031 -> xác minh đủ 3 sản phẩm & tổng KPI
    const year2031Wait = adminPage.waitForResponse(
      (res) =>
        res.url().includes('/api/admin/reports/top-products-period') &&
        res.url().includes(`year=${TEST_YEAR}`) &&
        res.status() === 200,
      { timeout: 15000 },
    );
    await adminPage.getByLabel('Chọn năm thống kê sản phẩm').selectOption(String(TEST_YEAR));
    await year2031Wait;

    const adminRowA = adminPage.locator('tr').filter({ hasText: prodAName }).first();
    await adminRowA.waitFor({ state: 'visible', timeout: 10000 });
    await adminPage.locator('tr').filter({ hasText: prodV2Name }).first().waitFor();
    await adminPage.locator('tr').filter({ hasText: prodBName }).first().waitFor();
    await adminPage.getByText('8.220.000₫', { exact: true }).waitFor();

    // Chuyển sang Tháng -> hiện tiêu đề "Theo Tháng" & cột T1..T12
    const adminMonthUiWait = adminPage.waitForResponse(
      (res) =>
        res.url().includes('/api/admin/reports/top-products-period') &&
        res.url().includes('granularity=month') &&
        res.status() === 200,
      { timeout: 15000 },
    );
    await adminPage.getByRole('tab', { name: 'Tháng', exact: true }).click();
    await adminMonthUiWait;
    await adminPage
      .getByRole('heading', { name: 'Thống Kê Sản Phẩm Theo Tháng', exact: true })
      .waitFor();
    await adminPage.getByRole('columnheader', { name: 'T12', exact: true }).waitFor();

    // Chuyển sang Năm -> hiện tiêu đề "Theo Năm", ẩn dropdown chọn năm lẻ, có cột 2031
    const adminYearUiWait = adminPage.waitForResponse(
      (res) =>
        res.url().includes('/api/admin/reports/top-products-period') &&
        res.url().includes('granularity=year') &&
        res.status() === 200,
      { timeout: 15000 },
    );
    await adminPage.getByRole('tab', { name: 'Năm', exact: true }).click();
    await adminYearUiWait;
    await adminPage
      .getByRole('heading', { name: 'Thống Kê Sản Phẩm Theo Năm', exact: true })
      .waitFor();
    assert.equal(await adminPage.getByLabel('Chọn năm thống kê sản phẩm').count(), 0);
    await adminPage.getByRole('columnheader', { name: String(TEST_YEAR), exact: true }).waitFor();

    // Quay lại Quý -> bấm dòng PROD-A để lọc biểu đồ & KPI bên phải -> bấm Xem tất cả để khôi phục
    const adminBackQuarterWait = adminPage.waitForResponse(
      (res) =>
        res.url().includes('/api/admin/reports/top-products-period') &&
        res.url().includes('granularity=quarter') &&
        res.status() === 200,
      { timeout: 15000 },
    );
    await adminPage.getByRole('tab', { name: 'Quý', exact: true }).click();
    await adminBackQuarterWait;

    await adminRowA.click();
    await adminPage.getByRole('button', { name: 'Xem tất cả', exact: true }).waitFor();
    await adminPage.getByText('Doanh thu sản phẩm', { exact: true }).waitFor();
    await adminPage.getByText('2.820.000₫').first().waitFor();

    // Bấm nút Xuất Excel ngay trong khối Thống Kê Sản Phẩm (sẽ gửi kèm productId của PROD-A)
    const adminPanelSection = adminPage
      .locator('section')
      .filter({
        has: adminPage.getByRole('heading', { name: 'Thống Kê Sản Phẩm Theo Quý', exact: true }),
      })
      .first();
    const adminUiExportWait = adminPage.waitForResponse(
      (res) =>
        res.url().includes('/api/excel/export/top-products-period') &&
        res.url().includes(`productId=${prodA.id}`) &&
        res.status() === 200,
      { timeout: 15000 },
    );
    await adminPanelSection.getByRole('button', { name: 'Xuất Excel', exact: true }).click();
    await adminUiExportWait;

    await adminPage.getByRole('button', { name: 'Xem tất cả', exact: true }).click();
    await adminPage.getByText('8.220.000₫', { exact: true }).waitFor();
    console.log(
      'PASS [TP-04]: Admin UI switches Month/Quarter/Year, syncs row selection with KPI/chart, resets cleanly, and exports Excel',
    );

    // =========================================================================
    // TP-05: Trình duyệt Vendor (:5175/dashboard) — Cô lập dữ liệu & Lọc sản phẩm + Xuất Excel
    // =========================================================================
    const vendorPage = await vendorContext.newPage();
    vendorPage.on('pageerror', (err) => browserErrors.push(`Vendor: ${err.message}`));
    vendorPage.on('dialog', async (d) => {
      nativeDialog = true;
      await d.dismiss();
    });

    await vendorPage.goto(`${VENDOR_BASE}/dashboard`, { waitUntil: 'domcontentloaded' });
    await vendorPage
      .getByRole('heading', { name: 'Thống Kê Sản Phẩm Theo Quý', exact: true })
      .waitFor({ timeout: 15000 });
    await vendorPage.getByText('Gian hàng của bạn', { exact: true }).waitFor();

    const vendorYear2031Wait = vendorPage.waitForResponse(
      (res) =>
        res.url().includes('/api/vendor/reports/top-products-period') &&
        res.url().includes(`year=${TEST_YEAR}`) &&
        res.status() === 200,
      { timeout: 15000 },
    );
    await vendorPage.getByLabel('Chọn năm thống kê sản phẩm').selectOption(String(TEST_YEAR));
    await vendorYear2031Wait;

    await vendorPage.locator('tr').filter({ hasText: prodAName }).first().waitFor();
    await vendorPage.locator('tr').filter({ hasText: prodBName }).first().waitFor();
    assert.equal(
      await vendorPage.getByText(prodV2Name).count(),
      0,
      'Vendor UI must never render products from another vendor',
    );
    await vendorPage.getByText('5.220.000₫', { exact: true }).waitFor();

    // Lọc bằng dropdown chọn PROD-B -> KPI cập nhật thành 6 SP & 2.400.000₫
    await vendorPage.getByLabel('Lọc biểu đồ theo sản phẩm').selectOption(prodB.id);
    await vendorPage.getByRole('button', { name: 'Xem tất cả', exact: true }).waitFor();
    await vendorPage.getByText('Doanh thu sản phẩm', { exact: true }).waitFor();

    // Bấm nút Xuất Excel trên giao diện Vendor
    const vendorPanelSection = vendorPage
      .locator('section')
      .filter({
        has: vendorPage.getByRole('heading', { name: 'Thống Kê Sản Phẩm Theo Quý', exact: true }),
      })
      .first();
    const vendorUiExportWait = vendorPage.waitForResponse(
      (res) =>
        res.url().includes('/api/excel/export/top-products-period') &&
        res.url().includes(`productId=${prodB.id}`) &&
        res.status() === 200,
      { timeout: 15000 },
    );
    await vendorPanelSection.getByRole('button', { name: 'Xuất Excel', exact: true }).click();
    await vendorUiExportWait;

    assert.equal(nativeDialog, false, 'Zero native window.alert/confirm dialogs allowed');
    assert.deepEqual(browserErrors, [], `Unexpected browser JS errors: ${browserErrors.join('; ')}`);
    console.log(
      'PASS [TP-05]: Vendor Dashboard isolates shop products, syncs product dropdown with KPI/chart, and exports Excel with zero JS errors',
    );
  } finally {
    await adminContext?.close().catch(() => {});
    await vendorContext?.close().catch(() => {});
    await browser?.close().catch(() => {});

    if (createdOrderIds.length > 0) {
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } }).catch(() => {});
    }
    await cleanupProductTree(prisma, createdProductIds);
    if (createdVendorIds.length > 0) {
      await prisma.vendor.deleteMany({ where: { id: { in: createdVendorIds } } }).catch(() => {});
    }
    if (createdClientIds.length > 0) {
      await prisma.client.deleteMany({ where: { id: { in: createdClientIds } } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.stack);
  process.exitCode = 1;
});
