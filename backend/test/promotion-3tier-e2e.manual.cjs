// Kịch bản Automation Test Chương trình Khuyến mãi 3 Tầng (Main-Sub) xuyên suốt Admin -> Storefront -> DB.
// Chạy lệnh: node test/promotion-3tier-e2e.manual.cjs
// Kiểm chứng:
//   PM-01: Tạo Chương trình KM năm hiện hành (Tầng 1: chỉ SP A giảm 20%, SP B KHÔNG giảm; Tầng 2: Hóa đơn >= 1.000.000đ giảm 100.000đ)
//   PM-02: Cập nhật danh sách SP trong chiến dịch nhiều lần không lỗi P2002
//   PM-03: Tạo Voucher Sàn (Tầng 3) gắn với chiến dịch KM
//   PM-04: Storefront ProductDetail: SP A hiển thị giá sau giảm Tầng 1, SP B giữ nguyên giá gốc
//   PM-05: Cart & OrderSummaryPanel tách rõ Giảm KM Sản phẩm + Giảm Mức tiền HĐ + Giảm Voucher
//   PM-06: Checkout lưu đúng snapshot 3 tầng (productPromoDiscount, invoiceTierDiscount, voucherDiscount, totalAmount) trong PostgreSQL
//   PM-07: Admin xóa mềm chiến dịch trên UI qua useConfirm(), DB giữ deletedAt + code '-DEL-...', cho phép tạo lại mã cũ

require('dotenv').config();
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const {
  launchBrowser,
  newPortalContext,
  loginAdminUI,
  loginClientUI,
  confirmModal,
  cleanupProductTree,
  cleanupClientTree,
} = require('./helpers/browser-helper.cjs');

const CLIENT_BASE = 'http://localhost:5173';
const ADMIN_BASE = 'http://localhost:5174';
const ADMIN_EMAIL = process.env.MIVA_TEST_ADMIN_EMAIL || 'admin1@miva.vn';
const ADMIN_PASS = process.env.MIVA_TEST_ADMIN_PASSWORD || 'admin123';
const VENDOR_EMAIL = process.env.MIVA_TEST_VENDOR_EMAIL || 'vendor1@miva.vn';

async function main() {
  const prisma = new PrismaClient();
  const tag = String(Date.now()).slice(-6);
  const createdProductIds = [];
  const createdClientIds = [];
  const createdCampaignIds = [];
  const createdVoucherIds = [];
  let browser;
  let adminContext;
  let clientContext;

  try {
    const vendor = await prisma.vendor.findUniqueOrThrow({ where: { email: VENDOR_EMAIL } });
    const category = await prisma.category.findFirstOrThrow({ where: { deletedAt: null } });

    // Tạo 2 sản phẩm: SP A (thuộc đợt KM, 1.000.000đ) và SP B (KHÔNG thuộc đợt KM, 500.000đ)
    const prodA = await prisma.product.create({
      data: {
        name: `PROMO-3T-SP-A-${tag}`,
        slug: `promo-3t-sp-a-${tag}`,
        status: 'active',
        categoryId: category.id,
        vendorId: vendor.id,
        colors: {
          create: {
            color: 'Đỏ Đô',
            imageUrls: ['https://placehold.co/600x600/png'],
            variants: {
              create: { size: 'M', stock: 20, price: 1000000 },
            },
          },
        },
      },
      include: { colors: { include: { variants: true } } },
    });
    const prodB = await prisma.product.create({
      data: {
        name: `PROMO-3T-SP-B-${tag}`,
        slug: `promo-3t-sp-b-${tag}`,
        status: 'active',
        categoryId: category.id,
        vendorId: vendor.id,
        colors: {
          create: {
            color: 'Trắng',
            imageUrls: ['https://placehold.co/600x600/png'],
            variants: {
              create: { size: 'M', stock: 20, price: 500000 },
            },
          },
        },
      },
      include: { colors: { include: { variants: true } } },
    });
    createdProductIds.push(prodA.id, prodB.id);
    const varA = prodA.colors[0].variants[0];
    const varB = prodB.colors[0].variants[0];

    const clientEmail = `promo3t.client.${tag}@miva-test.vn`;
    const clientPass = 'MivaPromo@2026';
    const client = await prisma.client.create({
      data: {
        email: clientEmail,
        password: await bcrypt.hash(clientPass, 10),
        fullName: `Khách KM 3 Tầng ${tag}`,
        phone: `091234${tag.slice(-4)}`,
        status: 'active',
      },
    });
    createdClientIds.push(client.id);

    browser = await launchBrowser();
    adminContext = await newPortalContext(browser, 'promotion-3tier-admin');
    clientContext = await newPortalContext(browser, 'promotion-3tier-client');

    const adminPage = await adminContext.newPage();
    await loginAdminUI(adminPage, ADMIN_EMAIL, ADMIN_PASS, ADMIN_BASE);

    const now = new Date();
    const startDate = new Date(now.getTime() - 3600_000).toISOString();
    const endDate = new Date(now.getTime() + 7 * 86400_000).toISOString();
    const campaignCode = `KM3T_${tag}`;

    // =========================================================================
    // PM-01: Tạo Chương trình KM Main-Sub (Tầng 1: SP A -20%; Tầng 2: HĐ >= 1.000.000đ -100.000đ)
    // =========================================================================
    const createCampRes = await adminContext.request.post(`${ADMIN_BASE}/api/promotions`, {
      headers: { 'x-app-role': 'admin' },
      data: {
        code: campaignCode,
        name: `Chiến dịch KM 3 Tầng ${tag}`,
        year: now.getFullYear(),
        season: 'AutoTest',
        startDate,
        endDate,
        status: 'active',
        isActive: true,
        productDiscounts: [
          { productId: prodA.id, discountType: 'percentage', discountValue: 20 },
        ],
        invoiceTiers: [
          {
            tierName: 'Hóa đơn từ 1 triệu',
            invoiceType: 'gold',
            minOrderAmount: 1000000,
            discountType: 'fixed_amount',
            discountValue: 100000,
          },
        ],
      },
    });
    assert.equal(createCampRes.status(), 201, `Create campaign failed: ${await createCampRes.text()}`);
    const campRaw = await createCampRes.json();
    const campData = campRaw?.data ?? campRaw;
    assert.ok(campData?.id, `Unexpected create campaign response: ${JSON.stringify(campRaw)}`);
    createdCampaignIds.push(campData.id);
    assert.equal(campData.productDiscounts.length, 1);
    assert.equal(campData.invoiceTiers.length, 1);
    console.log('PASS [PM-01]: Created annual Promotion Campaign (Tier 1 product A + Tier 2 invoice tier)');

    // =========================================================================
    // PM-02: Cập nhật danh sách SP nhiều lần (gỡ SP A rồi thêm lại SP A) -> không P2002
    // =========================================================================
    const upd1 = await adminContext.request.patch(`${ADMIN_BASE}/api/promotions/${campData.id}`, {
      headers: { 'x-app-role': 'admin' },
      data: { productDiscounts: [] },
    });
    assert.equal(upd1.status(), 200, `Update #1 failed: ${await upd1.text()}`);

    const upd2 = await adminContext.request.patch(`${ADMIN_BASE}/api/promotions/${campData.id}`, {
      headers: { 'x-app-role': 'admin' },
      data: {
        productDiscounts: [
          { productId: prodA.id, discountType: 'percentage', discountValue: 20 },
        ],
      },
    });
    assert.equal(upd2.status(), 200, `Update #2 (re-adding same product) must not throw P2002: ${await upd2.text()}`);
    console.log('PASS [PM-02]: Repeated campaign productDiscounts sync succeeded without P2002');

    // =========================================================================
    // PM-03: Tạo Voucher Sàn (Tầng 3) gắn chiến dịch (-50.000đ)
    // =========================================================================
    const voucherCode = `VCH3T${tag}`;
    const createVchRes = await adminContext.request.post(`${ADMIN_BASE}/api/vouchers`, {
      headers: { 'x-app-role': 'admin' },
      data: {
        code: voucherCode,
        name: `Voucher Tầng 3 ${tag}`,
        campaignId: campData.id,
        discountType: 'fixed_amount',
        discountValue: 50000,
        minOrderAmount: 1000000,
        quantity: 50,
        perUserLimit: 5,
        startDate,
        endDate,
        status: 'active',
      },
    });
    assert.equal(createVchRes.status(), 201, `Create platform voucher failed: ${await createVchRes.text()}`);
    const vchRaw = await createVchRes.json();
    const voucherData = vchRaw?.data ?? vchRaw;
    createdVoucherIds.push(voucherData.id);
    console.log('PASS [PM-03]: Created Tier 3 platform voucher linked to promotion campaign');

    // =========================================================================
    // PM-04: Storefront ProductDetail — SP A được áp KM Tầng 1 (-200.000đ), SP B KHÔNG được áp
    // =========================================================================
    const activePromoRes = await clientContext.request.get(
      `${CLIENT_BASE}/api/promotions/active?productIds=${prodA.id},${prodB.id}`,
    );
    assert.equal(activePromoRes.status(), 200);
    const activePromoRaw = await activePromoRes.json();
    const activePromoData = activePromoRaw?.data ?? activePromoRaw;
    assert.ok(activePromoData.productPromos?.[prodA.id], 'Product A must have active Tier 1 promo');
    assert.equal(activePromoData.productPromos?.[prodB.id], undefined, 'Product B must NOT have Tier 1 promo');

    const clientPage = await clientContext.newPage();
    await loginClientUI(clientPage, clientEmail, clientPass, CLIENT_BASE);

    await clientPage.goto(`${CLIENT_BASE}/products/${prodA.id}`, { waitUntil: 'domcontentloaded' });
    await clientPage.getByText('1.000.000').first().waitFor({ state: 'visible', timeout: 12000 });
    await clientPage.getByText(/200\.000|800\.000/).first().waitFor({ state: 'visible', timeout: 8000 });

    await clientPage.goto(`${CLIENT_BASE}/products/${prodB.id}`, { waitUntil: 'domcontentloaded' });
    await clientPage.getByText('500.000').first().waitFor({ state: 'visible', timeout: 12000 });
    const hasTier1OnB = await clientPage.getByText(/KM sản phẩm|\(KM SP\)/i).isVisible().catch(() => false);
    assert.equal(hasTier1OnB, false, 'Product B not in campaign MUST NOT show Tier 1 promo discount');
    console.log('PASS [PM-04]: ProductDetail applies Tier 1 discount ONLY to Product A (-200k) and NOT Product B (500k)');

    // =========================================================================
    // PM-05 & PM-06: Thêm SP A (1tr) + SP B (500k) vào giỏ -> Preview & Checkout kiểm chứng 3 tầng
    //   Subtotal = 1.500.000
    //   Tier 1 (SP A -20%) = 200.000 -> sau Tầng 1 = 1.300.000 (>= 1.000.000)
    //   Tier 2 (HĐ >= 1tr) = 100.000 -> sau Tầng 2 = 1.200.000
    //   Tier 3 (Voucher)   =  50.000 -> Tổng tiền hàng sau giảm = 1.150.000 (+ ship)
    // =========================================================================
    for (const variantId of [varA.id, varB.id]) {
      const addCartRes = await clientContext.request.post(`${CLIENT_BASE}/api/cart/items`, {
        headers: { 'x-app-role': 'client' },
        data: { productVariantId: variantId, quantity: 1 },
      });
      assert.equal(addCartRes.status(), 201, `Add cart item failed: ${await addCartRes.text()}`);
    }

    const previewRes = await clientContext.request.post(`${CLIENT_BASE}/api/orders/preview`, {
      headers: { 'x-app-role': 'client' },
      data: {
        voucherCodes: [voucherCode],
      },
    });
    assert.equal(previewRes.status(), 201, `Preview checkout failed: ${await previewRes.text()}`);
    const previewRaw = await previewRes.json();
    const preview = previewRaw?.data ?? previewRaw;
    assert.equal(Number(preview.productPromoDiscount), 200000, 'Expected Tier 1 productPromoDiscount = 200.000');
    assert.equal(Number(preview.invoiceTierDiscount), 100000, 'Expected Tier 2 invoiceTierDiscount = 100.000');
    assert.equal(Number(preview.voucherDiscount), 50000, 'Expected Tier 3 voucherDiscount = 50.000');

    // Mở trang Giỏ hàng kiểm chứng UI tách dòng KM Sản phẩm & Mức tiền HĐ
    await clientPage.goto(`${CLIENT_BASE}/cart`, { waitUntil: 'domcontentloaded' });
    await clientPage.getByText('Giảm KM Sản phẩm').first().waitFor({ state: 'visible', timeout: 12000 });
    await clientPage.getByText('Giảm Mức tiền HĐ').first().waitFor({ state: 'visible', timeout: 8000 });
    console.log('PASS [PM-05]: Cart & OrderSummaryPanel display separated Tier 1 & Tier 2 promo discounts');

    // Checkout qua API và đối chiếu snapshot trong PostgreSQL
    const checkoutRes = await clientContext.request.post(`${CLIENT_BASE}/api/orders/checkout`, {
      headers: { 'x-app-role': 'client' },
      data: {
        voucherCodes: [voucherCode],
        paymentMethod: 'cod',
        shippingAddress: '88 Nguyễn Huệ, Quận 1, TP.HCM',
        receiverName: client.fullName,
        receiverPhone: client.phone,
      },
    });
    assert.equal(checkoutRes.status(), 201, `Checkout failed: ${await checkoutRes.text()}`);
    const checkoutRaw = await checkoutRes.json();
    const checkoutPayload = checkoutRaw?.data ?? checkoutRaw;
    const orderObj = Array.isArray(checkoutPayload?.orders)
      ? checkoutPayload.orders[0]
      : checkoutPayload;
    const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderObj.id } });
    assert.equal(Number(dbOrder.productPromoDiscount), 200000);
    assert.equal(Number(dbOrder.invoiceTierDiscount), 100000);
    assert.equal(Number(dbOrder.voucherDiscount), 50000);
    assert.equal(Number(dbOrder.discountAmount), 350000);
    console.log('PASS [PM-06]: PostgreSQL Order snapshot preserves exact 3-tier discounts (200k + 100k + 50k = 350k)');

    // =========================================================================
    // PM-07: Admin xóa mềm chiến dịch trên UI qua useConfirm() -> DB giữ bản ghi & giải phóng mã
    // =========================================================================
    await adminPage.goto(`${ADMIN_BASE}/catalog?tab=promotions`, { waitUntil: 'domcontentloaded' });
    await adminPage.getByText(campaignCode).first().waitFor({ state: 'visible', timeout: 12000 });
    const row = adminPage.locator('div[role="button"]').filter({ hasText: campaignCode }).first();
    await row.waitFor({ state: 'visible', timeout: 12000 });
    const deleteWait = adminPage.waitForResponse(
      (res) =>
        res.request().method() === 'DELETE' &&
        new URL(res.url()).pathname === `/api/promotions/${campData.id}`,
    );
    await row.locator('button[title="Xóa mềm"]').click();
    await confirmModal(adminPage);
    assert.equal((await deleteWait).status(), 200, 'Soft-delete promotion campaign failed');

    const dbDeletedCamp = await prisma.promotionCampaign.findUniqueOrThrow({
      where: { id: campData.id },
    });
    assert.ok(dbDeletedCamp.deletedAt !== null, 'Soft-deleted campaign must keep deletedAt');
    assert.ok(
      dbDeletedCamp.code.includes('-DEL-'),
      `Archived campaign code must include -DEL-, got ${dbDeletedCamp.code}`,
    );

    // Tạo lại chiến dịch với đúng mã cũ -> phải thành công
    const recreateRes = await adminContext.request.post(`${ADMIN_BASE}/api/promotions`, {
      headers: { 'x-app-role': 'admin' },
      data: {
        code: campaignCode,
        name: `Tái sử dụng mã ${tag}`,
        year: now.getFullYear(),
        startDate,
        endDate,
        status: 'draft',
        isActive: false,
      },
    });
    assert.equal(recreateRes.status(), 201, 'Must allow reusing campaign code after soft-delete');
    const recreatedRaw = await recreateRes.json();
    const recreated = recreatedRaw?.data ?? recreatedRaw;
    createdCampaignIds.push(recreated.id);
    console.log('PASS [PM-07]: Promotion soft-delete via useConfirm() preserves DB row and releases campaign code');
  } finally {
    await adminContext?.close().catch(() => {});
    await clientContext?.close().catch(() => {});
    await browser?.close().catch(() => {});
    if (createdClientIds.length) {
      await cleanupClientTree(prisma, createdClientIds);
    }
    if (createdVoucherIds.length) {
      await prisma.voucherDetail.deleteMany({ where: { voucherId: { in: createdVoucherIds } } });
      await prisma.voucher.deleteMany({ where: { id: { in: createdVoucherIds } } });
    }
    if (createdCampaignIds.length) {
      await prisma.promotionProductDiscount.deleteMany({
        where: { campaignId: { in: createdCampaignIds } },
      });
      await prisma.promotionInvoiceTier.deleteMany({
        where: { campaignId: { in: createdCampaignIds } },
      });
      await prisma.promotionCampaign.deleteMany({ where: { id: { in: createdCampaignIds } } });
    }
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
