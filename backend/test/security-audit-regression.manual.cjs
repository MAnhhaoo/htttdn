// Kịch bản Automation Test Hồi quy Bảo mật (OWASP & Audit Regression — Tầng 2 API).
// Chạy lệnh: node test/security-audit-regression.manual.cjs
// Kiểm chứng:
//   SC-01: Vendor tạo Survey gửi scope='platform' bị server ép về 'vendor'
//   SC-02: Nhân viên/tài khoản bị hạn chế canManageVendors=false gọi duyệt Vendor bị chặn 403
//   SC-03: Vendor xem lượt dùng voucher bị che PII (email/SĐT khách hàng không lộ thô)
//   SC-04: Query phân trang ?itemPerPage=99999 bị giới hạn <= 100
//   SC-05: Upload ảnh sản phẩm sai magic-byte bị từ chối 400 và không để lại file rác trong uploads/
//   SC-06: Endpoint refund-request & refund-decision chặn payload sai chuẩn bằng Zod DTO (400)

require('dotenv').config();
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const { request } = require('../../frontend/node_modules/playwright');

const API_BASE = process.env.MIVA_API_BASE || 'http://localhost:3000';
const ADMIN_EMAIL = process.env.MIVA_TEST_ADMIN_EMAIL || 'admin1@miva.vn';
const ADMIN_PASS = process.env.MIVA_TEST_ADMIN_PASSWORD || 'admin123';
const VENDOR_EMAIL = process.env.MIVA_TEST_VENDOR_EMAIL || 'vendor1@miva.vn';
const VENDOR_PASS = process.env.MIVA_TEST_VENDOR_PASSWORD || 'admin123';

async function signIn(role, email, password) {
  const ctx = await request.newContext({ baseURL: API_BASE });
  const res = await ctx.post('/api/auth/sign-in', {
    headers: { 'x-app-role': role },
    data: { email, password },
  });
  assert.equal(res.status(), 201, `Sign-in failed for ${role} (${email}): ${await res.text()}`);
  const payload = await res.json();
  const data = payload?.data ?? payload;
  const token = data?.accessToken;
  const headers = { 'x-app-role': role };
  if (token) headers.Authorization = `Bearer ${token}`;
  return { ctx, headers, data };
}

async function main() {
  const prisma = new PrismaClient();
  const tag = String(Date.now()).slice(-6);
  const createdSurveyIds = [];
  const createdEmployeeIds = [];
  const createdVoucherIds = [];
  const createdClientIds = [];
  const createdOrderIds = [];
  const contexts = [];

  try {
    const admin = await signIn('admin', ADMIN_EMAIL, ADMIN_PASS);
    const vendor = await signIn('vendor', VENDOR_EMAIL, VENDOR_PASS);
    contexts.push(admin.ctx, vendor.ctx);

    // =========================================================================
    // SC-01: Vendor không thể leo thang Survey scope='platform'
    // =========================================================================
    const surveyRes = await vendor.ctx.post('/api/surveys', {
      headers: vendor.headers,
      data: {
        title: `SEC-TEST-SURVEY-${tag}`,
        description: 'Kiểm thử chặn leo thang đặc quyền scope platform',
        scope: 'platform',
        audienceType: 'vendor_buyers',
        triggerType: 'manual',
        questions: [
          {
            question: 'Bạn hài lòng không?',
            type: 'single_choice',
            required: true,
            position: 0,
            options: [
              { content: 'Có', position: 0 },
              { content: 'Không', position: 1 },
            ],
          },
        ],
      },
    });
    assert.equal(surveyRes.status(), 201, `Vendor survey creation failed: ${await surveyRes.text()}`);
    const surveyBody = await surveyRes.json();
    const createdSurvey = surveyBody?.data ?? surveyBody;
    createdSurveyIds.push(createdSurvey.id);
    assert.equal(
      createdSurvey.scope,
      'vendor',
      `Vendor survey scope must be forced to 'vendor', got '${createdSurvey.scope}'`,
    );
    console.log('PASS [SC-01]: Vendor creating survey with scope=platform is forced to scope=vendor');

    // =========================================================================
    // SC-02: Nhân viên có restrictions.canManageVendors=false bị chặn 403 khi duyệt Vendor
    // =========================================================================
    const restrictedEmail = `sec.restricted.emp.${tag}@miva-test.vn`;
    const passHash = await bcrypt.hash('MivaSec@2026', 10);
    const restrictedEmp = await prisma.employee.create({
      data: {
        employeeCode: `SECEMP${tag}`,
        email: restrictedEmail,
        password: passHash,
        fullName: `Restricted Employee ${tag}`,
        department: 'Phòng Quản lý Đối tác',
        position: 'Chuyên viên',
        hireDate: new Date(),
        status: 'active',
        permissions: { restrictions: { canManageVendors: false } },
      },
    });
    createdEmployeeIds.push(restrictedEmp.id);
    const restricted = await signIn('employee', restrictedEmail, 'MivaSec@2026');
    contexts.push(restricted.ctx);

    const regListRes = await restricted.ctx.get('/api/vendors/admin/registrations', {
      headers: restricted.headers,
    });
    assert.equal(
      regListRes.status(),
      403,
      `Restricted employee must receive 403 on GET /api/vendors/admin/registrations, got ${regListRes.status()}`,
    );
    console.log('PASS [SC-02]: Employee with restrictions.canManageVendors=false blocked with 403');

    // =========================================================================
    // SC-03: Vendor xem lượt dùng voucher bị che PII (email/SĐT khách không lộ thô)
    // =========================================================================
    const vendorRecord = await prisma.vendor.findUniqueOrThrow({ where: { email: VENDOR_EMAIL } });
    const rawClientEmail = `pii.secret.customer.${tag}@miva-test.vn`;
    const rawClientPhone = `0987654${tag.slice(-3)}`;
    const client = await prisma.client.create({
      data: {
        email: rawClientEmail,
        password: passHash,
        fullName: `Khách PII ${tag}`,
        phone: rawClientPhone,
        status: 'active',
      },
    });
    createdClientIds.push(client.id);

    const now = new Date();
    const voucher = await prisma.voucher.create({
      data: {
        code: `SECPII${tag}`,
        name: `Voucher PII Test ${tag}`,
        scope: 'vendor',
        vendorId: vendorRecord.id,
        discountType: 'fixed_amount',
        discountValue: 10000,
        minOrderAmount: 0,
        quantity: 10,
        usedQuantity: 1,
        startDate: new Date(now.getTime() - 3600_000),
        endDate: new Date(now.getTime() + 86400_000),
        status: 'active',
      },
    });
    createdVoucherIds.push(voucher.id);

    const dummyOrder = await prisma.order.create({
      data: {
        orderCode: `SEC-PII-${tag}`,
        clientId: client.id,
        vendorId: vendorRecord.id,
        subtotalAmount: 100000,
        discountAmount: 10000,
        shippingFee: 0,
        totalAmount: 90000,
        status: 'pending',
        shippingAddress: '123 Đường Test Bảo Mật, Quận 1, TP.HCM',
      },
    });
    createdOrderIds.push(dummyOrder.id);

    await prisma.voucherDetail.create({
      data: {
        voucherId: voucher.id,
        orderId: dummyOrder.id,
        discountAmount: 10000,
      },
    });

    const usageRes = await vendor.ctx.get(`/api/vouchers/${voucher.id}/usage`, {
      headers: vendor.headers,
    });
    assert.equal(usageRes.status(), 200, `Expected 200 on voucher usage-detail: ${await usageRes.text()}`);
    const usageText = await usageRes.text();
    assert.ok(
      !usageText.includes(rawClientEmail),
      'Vendor voucher usage response MUST NOT leak raw customer email',
    );
    assert.ok(
      !usageText.includes(rawClientPhone),
      'Vendor voucher usage response MUST NOT leak raw customer phone',
    );
    console.log('PASS [SC-03]: Vendor voucher usage detail masks customer email & phone PII');

    // =========================================================================
    // SC-04: Pagination cap — itemPerPage=99999 bị giới hạn <= 100
    // =========================================================================
    const ordersPageRes = await admin.ctx.get('/api/orders/admin/all?page=1&itemPerPage=99999', {
      headers: admin.headers,
    });
    assert.equal(ordersPageRes.status(), 200, `Admin orders list failed: ${await ordersPageRes.text()}`);
    const ordersPageBody = await ordersPageRes.json();
    const ordersPageData = ordersPageBody?.data ?? ordersPageBody;
    const returnedLimit =
      ordersPageData?.pagination?.itemPerPage ??
      ordersPageData?.itemPerPage ??
      (Array.isArray(ordersPageData?.list) ? ordersPageData.list.length : 0);
    assert.ok(
      returnedLimit <= 100,
      `Pagination itemPerPage must be capped at <= 100, got ${returnedLimit}`,
    );
    console.log(`PASS [SC-04]: Pagination pipe caps itemPerPage=99999 down to <= 100 (${returnedLimit})`);

    // =========================================================================
    // SC-05: Upload ảnh sản phẩm giả mạo magic-byte bị chặn 400 & không để lại file rác
    // =========================================================================
    const uploadsDir = path.resolve(__dirname, '../uploads/products');
    const filesBefore = fs.existsSync(uploadsDir) ? new Set(fs.readdirSync(uploadsDir)) : new Set();

    const fakeImgRes = await vendor.ctx.post('/api/products/upload-image', {
      headers: vendor.headers,
      multipart: {
        images: {
          name: `fake-${tag}.jpg`,
          mimeType: 'image/jpeg',
          buffer: Buffer.from('THIS_IS_PLAIN_TEXT_NOT_A_JPEG_IMAGE'),
        },
      },
    });
    assert.equal(
      fakeImgRes.status(),
      400,
      `Fake image upload must return 400, got ${fakeImgRes.status()}: ${await fakeImgRes.text()}`,
    );
    const filesAfter = fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : [];
    const leftoverFiles = filesAfter.filter((f) => !filesBefore.has(f));
    assert.equal(
      leftoverFiles.length,
      0,
      `Rejected upload must clean up temporary files, found leftovers: ${leftoverFiles.join(', ')}`,
    );
    console.log('PASS [SC-05]: Spoofed image upload rejected with 400 and zero orphan files left');

    // =========================================================================
    // SC-06: Zod DTO validation cho refund-request & refund-decision
    // =========================================================================
    const clientSign = await signIn('client', rawClientEmail, 'MivaSec@2026');
    contexts.push(clientSign.ctx);

    const badRefundReq = await clientSign.ctx.post(`/api/orders/${dummyOrder.id}/refund-request`, {
      headers: clientSign.headers,
      data: { reason: 'ok', injectedField: 'hack' },
    });
    assert.equal(
      badRefundReq.status(),
      400,
      `Strict RefundRequestDto must reject unknown fields with 400, got ${badRefundReq.status()}`,
    );

    const badDecideReq = await admin.ctx.post(`/api/orders/${dummyOrder.id}/refund-decision`, {
      headers: admin.headers,
      data: { action: 'invalid_action' },
    });
    assert.equal(
      badDecideReq.status(),
      400,
      `Strict DecideRefundDto must reject invalid action with 400, got ${badDecideReq.status()}`,
    );
    console.log('PASS [SC-06]: RefundRequestDto & DecideRefundDto strictly validate payloads (400)');
  } finally {
    for (const ctx of contexts) {
      await ctx.dispose().catch(() => {});
    }
    if (createdVoucherIds.length) {
      await prisma.voucherDetail.deleteMany({ where: { voucherId: { in: createdVoucherIds } } });
      await prisma.voucher.deleteMany({ where: { id: { in: createdVoucherIds } } });
    }
    if (createdOrderIds.length) {
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    }
    if (createdClientIds.length) {
      await prisma.client.deleteMany({ where: { id: { in: createdClientIds } } });
    }
    if (createdSurveyIds.length) {
      await prisma.survey.deleteMany({ where: { id: { in: createdSurveyIds } } });
    }
    if (createdEmployeeIds.length) {
      await prisma.employee.deleteMany({ where: { id: { in: createdEmployeeIds } } });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.stack || err.message);
  process.exitCode = 1;
});
