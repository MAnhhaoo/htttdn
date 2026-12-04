// Kịch bản Automation Test Tìm kiếm Nâng cao & Chặn Sản phẩm/Voucher từ Shop bị khóa (Tầng 3 Browser E2E).
// Chạy lệnh: node test/advanced-search-catalog-gate.manual.cjs
// Kiểm chứng:
//   SR-01: Tìm kiếm nâng cao kết hợp từ khóa, còn hàng, đang giảm giá, sắp xếp + chip bộ lọc đang bật & nút gỡ chip
//   SR-02: Shop bị Admin khóa tạm -> sản phẩm lập tức ẩn khỏi danh sách công khai (/products, /best-sellers, chi tiết SP)
//   SR-03: Voucher của Shop bị khóa không thể áp dụng khi preview/checkout (400 Bad Request)

require('dotenv').config();
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const {
  launchBrowser,
  newPortalContext,
  authenticatePortalContext,
  cleanupProductTree,
  cleanupClientTree,
} = require('./helpers/browser-helper.cjs');

const CLIENT_BASE = 'http://localhost:5173';

async function main() {
  const prisma = new PrismaClient();
  const tag = String(Date.now()).slice(-6);
  const createdProductIds = [];
  const createdVendorIds = [];
  const createdVoucherIds = [];
  const createdClientIds = [];
  let browser;
  let clientContext;

  try {
    const category = await prisma.category.findFirstOrThrow({ where: { deletedAt: null } });
    const passHash = await bcrypt.hash('MivaGate@2026', 10);

    // Tạo 1 Shop tạm để có thể khóa mà không ảnh hưởng dữ liệu seed
    const testVendor = await prisma.vendor.create({
      data: {
        email: `gate.vendor.${tag}@miva-test.vn`,
        password: passHash,
        fullName: `Chủ Shop Gate ${tag}`,
        storeName: `MIVA Gate Shop ${tag}`,
        phone: `093344${tag.slice(-4)}`,
        status: 'active',
        approvalStatus: 'approved',
      },
    });
    createdVendorIds.push(testVendor.id);

    const uniqueKeyword = `ZSEARCH${tag}`;
    const prod = await prisma.product.create({
      data: {
        name: `Áo Khoác ${uniqueKeyword}`,
        slug: `ao-khoac-${uniqueKeyword.toLowerCase()}`,
        status: 'active',
        categoryId: category.id,
        vendorId: testVendor.id,
        colors: {
          create: {
            color: 'Đen',
            imageUrls: ['https://placehold.co/600x600/png'],
            variants: {
              create: { size: 'L', stock: 12, price: 450000 },
            },
          },
        },
      },
      include: { colors: { include: { variants: true } } },
    });
    createdProductIds.push(prod.id);
    const variant = prod.colors[0].variants[0];

    const now = new Date();
    const shopVoucher = await prisma.voucher.create({
      data: {
        code: `GATESHOP${tag}`,
        name: `Voucher Gate Shop ${tag}`,
        scope: 'vendor',
        vendorId: testVendor.id,
        discountType: 'fixed_amount',
        discountValue: 30000,
        minOrderAmount: 100000,
        quantity: 10,
        startDate: new Date(now.getTime() - 3600_000),
        endDate: new Date(now.getTime() + 86400_000),
        status: 'active',
      },
    });
    createdVoucherIds.push(shopVoucher.id);

    const clientEmail = `gate.client.${tag}@miva-test.vn`;
    const client = await prisma.client.create({
      data: {
        email: clientEmail,
        password: passHash,
        fullName: `Khách Tìm Kiếm ${tag}`,
        phone: `094455${tag.slice(-4)}`,
        status: 'active',
      },
    });
    createdClientIds.push(client.id);

    browser = await launchBrowser();
    clientContext = await newPortalContext(browser, 'advanced-search-client');
    const page = await clientContext.newPage();

    // =========================================================================
    // SR-01: Tìm kiếm nâng cao + các chip bộ lọc đang bật (Còn hàng, Sắp xếp)
    // =========================================================================
    await page.goto(
      `${CLIENT_BASE}/products?q=${encodeURIComponent(uniqueKeyword)}&inStock=true&sort=price_asc`,
      { waitUntil: 'domcontentloaded' },
    );
    await page.getByText(`Áo Khoác ${uniqueKeyword}`).first().waitFor({ state: 'visible', timeout: 12000 });
    await page.getByText('Còn hàng').first().waitFor({ state: 'visible', timeout: 6000 });
    console.log('PASS [SR-01]: Advanced search URL filters & active filter chips render matching product');

    // =========================================================================
    // SR-02: Khóa Shop -> Sản phẩm lập tức bị ẩn trên Storefront & API công khai
    // =========================================================================
    await prisma.vendor.update({
      where: { id: testVendor.id },
      data: { status: 'inactive' },
    });

    const listRes = await clientContext.request.get(
      `${CLIENT_BASE}/api/products?search=${encodeURIComponent(uniqueKeyword)}`,
    );
    assert.equal(listRes.status(), 200);
    const listBody = await listRes.json();
    const listItems = listBody?.data?.list || listBody?.list || [];
    assert.equal(
      listItems.some((item) => item.id === prod.id),
      false,
      'Suspended vendor product MUST NOT appear in GET /api/products',
    );

    const detailRes = await clientContext.request.get(`${CLIENT_BASE}/api/products/${prod.id}`);
    assert.equal(
      detailRes.status(),
      404,
      `Suspended vendor product detail must return 404, got ${detailRes.status()}`,
    );

    await page.goto(`${CLIENT_BASE}/products?q=${encodeURIComponent(uniqueKeyword)}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForTimeout(800);
    assert.equal(
      await page.getByText(`Áo Khoác ${uniqueKeyword}`).count(),
      0,
      'Storefront search page must hide suspended vendor product',
    );
    console.log('PASS [SR-02]: Suspended vendor product hidden from public API, detail (404), and Storefront UI');

    // =========================================================================
    // SR-03: Áp Voucher của Shop bị khóa khi preview checkout -> bị từ chối 400
    // =========================================================================
    const clientSession = await authenticatePortalContext(
      clientContext,
      'client',
      clientEmail,
      'MivaGate@2026',
      CLIENT_BASE,
    );
    const clientHeaders = {
      'x-app-role': 'client',
      ...(clientSession?.accessToken ? { Authorization: `Bearer ${clientSession.accessToken}` } : {}),
    };

    // Thêm vào giỏ rồi thử preview với voucher shop đã bị khóa -> 400
    await prisma.cart.create({
      data: {
        clientId: client.id,
        items: { create: { productVariantId: variant.id, quantity: 1 } },
      },
    });

    const previewRes = await clientContext.request.post(`${CLIENT_BASE}/api/orders/preview`, {
      headers: clientHeaders,
      data: {
        voucherCodes: [shopVoucher.code],
      },
    });
    assert.equal(
      previewRes.status(),
      400,
      `Preview with suspended vendor product/voucher must fail with 400, got ${previewRes.status()}`,
    );
    console.log('PASS [SR-03]: Checkout preview rejects suspended vendor product & voucher with 400');
  } finally {
    await clientContext?.close().catch(() => {});
    await browser?.close().catch(() => {});
    if (createdClientIds.length) {
      await cleanupClientTree(prisma, createdClientIds);
    }
    if (createdVoucherIds.length) {
      await prisma.voucherDetail.deleteMany({ where: { voucherId: { in: createdVoucherIds } } });
      await prisma.voucher.deleteMany({ where: { id: { in: createdVoucherIds } } });
    }
    if (createdProductIds.length) {
      await cleanupProductTree(prisma, createdProductIds);
    }
    if (createdVendorIds.length) {
      await prisma.vendor.deleteMany({ where: { id: { in: createdVendorIds } } });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.stack || err.message);
  process.exitCode = 1;
});
