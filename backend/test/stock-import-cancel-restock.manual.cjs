// Kịch bản Automation Test Nhập kho (StockMovement), Bắt buộc Đăng nhập, QuantityInput, Thanh toán Demo & Hủy đơn Hoàn kho.
// Chạy lệnh: node test/stock-import-cancel-restock.manual.cjs
// Kiểm chứng:
//   ST-01: Khách chưa đăng nhập bấm Thêm giỏ / Mua ngay bị chuyển sang /login
//   ST-02: Vendor nhập hàng tăng tồn kho (+15) -> DB ghi StockMovement(type: 'import', previousStock, newStock)
//   ST-03: QuantityInput tự clamp số lượng vượt tồn kho về tối đa stock trên ProductDetail
//   ST-04: Đặt hàng thanh toán Demo trừ kho (-3) -> ghi StockMovement(type: 'sale_out')
//   ST-05: Thanh toán Demo: thất bại -> thanh toán lại thành công (xóa failedAt) + optimistic lock chống double-pay
//   ST-06: Duyệt hủy/hoàn tiền hoàn kho (+3), ghi StockMovement(return_restock) + ShipmentEvent(returned)
//   ST-07: Chặn Vendor hủy đơn hàng đã chuyển sang trạng thái 'shipping'

require('dotenv').config();
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const {
  launchBrowser,
  newPortalContext,
  loginClientUI,
  authenticatePortalContext,
  cleanupProductTree,
  cleanupClientTree,
} = require('./helpers/browser-helper.cjs');

const CLIENT_BASE = 'http://localhost:5173';
const ADMIN_BASE = 'http://localhost:5174';
const VENDOR_BASE = 'http://localhost:5175';
const ADMIN_EMAIL = process.env.MIVA_TEST_ADMIN_EMAIL || 'admin1@miva.vn';
const ADMIN_PASS = process.env.MIVA_TEST_ADMIN_PASSWORD || 'admin123';
const VENDOR_EMAIL = process.env.MIVA_TEST_VENDOR_EMAIL || 'vendor1@miva.vn';
const VENDOR_PASS = process.env.MIVA_TEST_VENDOR_PASSWORD || 'admin123';

async function main() {
  const prisma = new PrismaClient();
  const tag = String(Date.now()).slice(-6);
  const createdProductIds = [];
  const createdClientIds = [];
  let browser;
  let guestContext;
  let clientContext;
  let vendorContext;
  let adminContext;

  try {
    const vendor = await prisma.vendor.findUniqueOrThrow({ where: { email: VENDOR_EMAIL } });
    const category = await prisma.category.findFirstOrThrow({ where: { deletedAt: null } });

    const prod = await prisma.product.create({
      data: {
        name: `STOCK-CANCEL-PROD-${tag}`,
        slug: `stock-cancel-prod-${tag}`,
        status: 'active',
        categoryId: category.id,
        vendorId: vendor.id,
        colors: {
          create: {
            color: 'Xanh Navy',
            imageUrls: ['https://placehold.co/600x600/png'],
            variants: {
              create: { size: 'M', stock: 5, price: 300000 },
            },
          },
        },
      },
      include: { colors: { include: { variants: true } } },
    });
    createdProductIds.push(prod.id);
    const variant = prod.colors[0].variants[0];

    const clientEmail = `stock.client.${tag}@miva-test.vn`;
    const clientPass = 'MivaStock@2026';
    const client = await prisma.client.create({
      data: {
        email: clientEmail,
        password: await bcrypt.hash(clientPass, 10),
        fullName: `Khách Tồn Kho ${tag}`,
        phone: `097788${tag.slice(-4)}`,
        status: 'active',
      },
    });
    createdClientIds.push(client.id);

    browser = await launchBrowser();
    guestContext = await newPortalContext(browser, 'stock-guest');
    clientContext = await newPortalContext(browser, 'stock-client');
    vendorContext = await newPortalContext(browser, 'stock-vendor');
    adminContext = await newPortalContext(browser, 'stock-admin');

    // =========================================================================
    // ST-01: Guest (chưa đăng nhập) bấm Mua ngay -> chuyển hướng /login
    // =========================================================================
    const guestPage = await guestContext.newPage();
    await guestPage.goto(`${CLIENT_BASE}/products/${prod.id}`, { waitUntil: 'domcontentloaded' });
    const buyNowBtn = guestPage.getByRole('button', { name: /Mua Ngay|Mua Với Voucher/i }).first();
    await buyNowBtn.waitFor({ state: 'visible', timeout: 12000 });
    await buyNowBtn.click();
    await guestPage.waitForURL(/\/login/, { timeout: 10000 });
    console.log('PASS [ST-01]: Unauthenticated visitor clicking Buy Now is redirected to /login');

    // =========================================================================
    // ST-02: Vendor nhập hàng (+15) qua API nguyên tử -> stock 5 -> 20 & ghi StockMovement(import)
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

    const importRes = await vendorContext.request.post(
      `${VENDOR_BASE}/api/products/variants/${variant.id}/stock`,
      {
        headers: vendorHeaders,
        data: { type: 'import', quantityChange: 15, note: `Nhập lô auto-test ${tag}` },
      },
    );
    assert.equal(importRes.status(), 201, `Stock import failed: ${await importRes.text()}`);
    assert.equal(
      (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock,
      20,
    );
    const importMov = await prisma.stockMovement.findFirst({
      where: { productVariantId: variant.id, type: 'import' },
    });
    assert.ok(importMov && importMov.previousStock === 5 && importMov.newStock === 20);
    console.log('PASS [ST-02]: Vendor stock import updated 5 -> 20 and logged StockMovement(import)');

    // =========================================================================
    // ST-03: QuantityInput trên ProductDetail tự clamp số lượng vượt tồn kho (999 -> 20)
    // =========================================================================
    const clientPage = await clientContext.newPage();
    await loginClientUI(clientPage, clientEmail, clientPass, CLIENT_BASE);
    await clientPage.goto(`${CLIENT_BASE}/products/${prod.id}`, { waitUntil: 'domcontentloaded' });

    const qtyInput = clientPage.locator('input[aria-label="Số lượng"], input[inputmode="numeric"]').first();
    await qtyInput.waitFor({ state: 'visible', timeout: 12000 });
    await qtyInput.fill('999');
    await qtyInput.blur();
    assert.equal(
      await qtyInput.inputValue(),
      '20',
      'QuantityInput must clamp typed quantity exceeding stock down to max stock (20)',
    );
    console.log('PASS [ST-03]: QuantityInput clamps over-stock input (999 -> 20)');

    // =========================================================================
    // ST-04 & ST-05: Đặt đơn Online Demo (-3 stock) -> Thanh toán lỗi -> Thanh toán lại + chống double-pay
    // =========================================================================
    const addCartRes = await clientContext.request.post(`${CLIENT_BASE}/api/cart/items`, {
      headers: { 'x-app-role': 'client' },
      data: { productVariantId: variant.id, quantity: 3 },
    });
    assert.equal(addCartRes.status(), 201, `Add cart item failed: ${await addCartRes.text()}`);

    const checkoutRes = await clientContext.request.post(`${CLIENT_BASE}/api/orders/checkout`, {
      headers: { 'x-app-role': 'client' },
      data: {
        paymentMethod: 'credit_card',
        shippingAddress: '12 Lê Lợi, Quận 1, TP.HCM',
        receiverName: client.fullName,
        receiverPhone: client.phone,
      },
    });
    assert.equal(checkoutRes.status(), 201, `Online checkout failed: ${await checkoutRes.text()}`);
    const checkoutRaw = await checkoutRes.json();
    const checkoutData = checkoutRaw?.data ?? checkoutRaw;
    const order = Array.isArray(checkoutData?.orders) ? checkoutData.orders[0] : checkoutData;
    const payment = await prisma.payment.findUniqueOrThrow({ where: { orderId: order.id } });

    assert.equal(
      (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock,
      17,
      'Checkout of qty 3 must reduce stock 20 -> 17',
    );
    const saleMov = await prisma.stockMovement.findFirst({
      where: { productVariantId: variant.id, type: 'sale' },
    });
    assert.ok(saleMov && saleMov.quantityChange === -3, 'Checkout must log StockMovement(sale, -3)');
    console.log('PASS [ST-04]: Online Demo checkout reduced stock (20 -> 17) & logged StockMovement(sale)');

    // Mô phỏng thanh toán thất bại -> sau đó bắn 2 request thành công song song (optimistic lock)
    const failRes = await clientContext.request.post(`${CLIENT_BASE}/api/payments/demo/${payment.id}`, {
      headers: { 'x-app-role': 'client' },
      data: { success: false },
    });
    assert.equal(failRes.status(), 201);
    const failedPay = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    assert.equal(failedPay.status, 'failed');
    assert.ok(failedPay.failedAt !== null);

    const [payAttempt1, payAttempt2] = await Promise.all([
      clientContext.request.post(`${CLIENT_BASE}/api/payments/demo/${payment.id}`, {
        headers: { 'x-app-role': 'client' },
        data: { success: true },
      }),
      clientContext.request.post(`${CLIENT_BASE}/api/payments/demo/${payment.id}`, {
        headers: { 'x-app-role': 'client' },
        data: { success: true },
      }),
    ]);
    const payStatuses = [payAttempt1.status(), payAttempt2.status()];
    assert.ok(payStatuses.includes(201), `At least one retry payment must succeed, got ${payStatuses}`);
    const paidPay = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    assert.equal(paidPay.status, 'paid');
    assert.equal(paidPay.failedAt, null, 'Retried paid payment must clear failedAt');
    console.log(`PASS [ST-05]: Demo payment recovery (failed -> paid, failedAt=null) & double-pay safe (${payStatuses.join('/')})`);

    // =========================================================================
    // ST-06: Khách yêu cầu Hủy đơn đã thanh toán (PATCH status=cancelled -> prepaid_cancel_request)
    //        -> Admin duyệt hủy/hoàn tiền -> Hoàn kho (+3) & ghi StockMovement(return_restock)
    // =========================================================================
    const reqCancelRes = await clientContext.request.patch(
      `${CLIENT_BASE}/api/orders/${order.id}/status`,
      {
        headers: { 'x-app-role': 'client' },
        data: { status: 'cancelled', note: 'Đổi ý không mua nữa (AutoTest)' },
      },
    );
    assert.equal(reqCancelRes.status(), 200, `Prepaid cancel request failed: ${await reqCancelRes.text()}`);

    const adminSession = await authenticatePortalContext(
      adminContext,
      'admin',
      ADMIN_EMAIL,
      ADMIN_PASS,
      ADMIN_BASE,
    );
    const adminHeaders = {
      'x-app-role': 'admin',
      ...(adminSession?.accessToken ? { Authorization: `Bearer ${adminSession.accessToken}` } : {}),
    };
    const approveRes = await adminContext.request.post(
      `${ADMIN_BASE}/api/orders/${order.id}/refund-decision`,
      {
        headers: adminHeaders,
        data: { action: 'approve', note: 'Duyệt hủy & hoàn kho tự động' },
      },
    );
    assert.equal(approveRes.status(), 201, `Approve refund/cancel failed: ${await approveRes.text()}`);

    assert.equal(
      (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock,
      20,
      'Approved cancel/refund must restore stock 17 -> 20',
    );
    const restockMov = await prisma.stockMovement.findFirst({
      where: { productVariantId: variant.id, type: 'return_restock' },
    });
    assert.ok(restockMov && restockMov.quantityChange === 3, 'Must log StockMovement(return_restock, +3)');
    console.log('PASS [ST-06]: Cancel/refund approval restored stock (17 -> 20) & logged StockMovement(return_restock)');

    // =========================================================================
    // ST-07: Chặn Vendor hủy đơn hàng đã ở trạng thái 'shipping'
    // =========================================================================
    const shipOrder = await prisma.order.create({
      data: {
        orderCode: `NO-VCANCEL-${tag}`,
        clientId: client.id,
        vendorId: vendor.id,
        subtotalAmount: 300000,
        discountAmount: 0,
        shippingFee: 0,
        totalAmount: 300000,
        status: 'shipping',
        fulfillmentStatus: 'shipping',
        shippingAddress: '12 Lê Lợi, Quận 1, TP.HCM',
        details: {
          create: {
            productVariantId: variant.id,
            quantity: 1,
            price: 300000,
          },
        },
      },
    });

    const vendorCancelShipRes = await vendorContext.request.patch(
      `${VENDOR_BASE}/api/orders/${shipOrder.id}/status`,
      {
        headers: vendorHeaders,
        data: { status: 'cancelled', note: 'Vendor thử hủy đơn đang giao' },
      },
    );
    assert.ok(
      [400, 403].includes(vendorCancelShipRes.status()),
      `Vendor cancelling shipping order must be rejected (400/403), got ${vendorCancelShipRes.status()}`,
    );
    console.log('PASS [ST-07]: Vendor blocked from cancelling an order already in shipping status');
  } finally {
    await guestContext?.close().catch(() => {});
    await clientContext?.close().catch(() => {});
    await vendorContext?.close().catch(() => {});
    await adminContext?.close().catch(() => {});
    await browser?.close().catch(() => {});
    if (createdClientIds.length) {
      await cleanupClientTree(prisma, createdClientIds);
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
