/**
 * Shared Print-to-PDF utilities for Vietnamese A4 invoices & analytics reports.
 * Uses semantic UTF-8 HTML with @media print styles so accented Vietnamese renders sharply without external font binaries.
 */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatVnd(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString('vi-VN')} ₫`;
}

function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString('vi-VN');
}

function openPrintWindow(title, bodyHtml, onBlocked) {
  const win = window.open('', '_blank', 'width=960,height=780');
  if (!win) {
    onBlocked?.('Trình duyệt đang chặn cửa sổ in (Pop-up). Vui lòng cho phép pop-up để xuất PDF.');
    return false;
  }

  win.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      font-size: 13px;
      line-height: 1.5;
      margin: 0;
      padding: 20px;
      background: #fff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.5px; }
    .subtitle { font-size: 12px; color: #475569; margin-top: 2px; }
    .doc-title { text-align: right; }
    .doc-title h1 { margin: 0; font-size: 18px; text-transform: uppercase; }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px;
      margin-bottom: 18px;
    }
    .meta-row { margin-bottom: 4px; }
    .meta-label { color: #64748b; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #1e293b; color: #fff; font-weight: 600; font-size: 12px; }
    .num { text-align: right; white-space: nowrap; }
    .center { text-align: center; }
    .summary-box {
      width: 340px;
      margin-left: auto;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px;
      background: #f8fafc;
    }
    .summary-line { display: flex; justify-content: space-between; margin-bottom: 6px; }
    .summary-total {
      display: flex;
      justify-content: space-between;
      font-size: 15px;
      font-weight: 800;
      border-top: 1px dashed #94a3b8;
      padding-top: 8px;
      margin-top: 8px;
      color: #0f172a;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px;
      background: #f8fafc;
    }
    .kpi-label { font-size: 11px; color: #64748b; text-transform: uppercase; }
    .kpi-value { font-size: 15px; font-weight: 800; margin-top: 4px; }
    h2 { font-size: 14px; margin: 18px 0 8px; text-transform: uppercase; color: #1e293b; }
    .footer {
      margin-top: 28px;
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: #64748b;
      border-top: 1px solid #e2e8f0;
      padding-top: 10px;
    }
    .no-print { text-align: right; margin-bottom: 12px; }
    .btn-print {
      background: #0f172a; color: #fff; border: none; padding: 8px 16px;
      border-radius: 6px; cursor: pointer; font-weight: 600;
    }
    @media print {
      .no-print { display: none; }
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn-print" onclick="window.print()">In / Lưu thành PDF</button>
  </div>
  ${bodyHtml}
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
  win.document.close();
  return true;
}

export function printInvoicePdf(order, options = {}) {
  if (!order) return false;
  const code = order.orderCode || order.id?.slice(0, 8)?.toUpperCase() || 'HOADON';
  const details = order.details || [];
  const subtotal = Number(order.subtotalAmount || 0);
  const productPromo = Number(order.productPromoDiscount || 0);
  const invoiceTier = Number(order.invoiceTierDiscount || 0);
  const voucherDisc = Number(order.voucherDiscount || 0);
  const totalDiscount = Number(order.discountAmount || 0);
  const shippingFee = Number(order.shippingFee || 0);
  const total = Number(order.totalAmount || 0);

  const rowsHtml = details
    .map((item, idx) => {
      const unitPrice = Number(item.price || 0);
      const qty = Number(item.quantity || 1);
      const variantLabel = [item.colorName, item.sizeName].filter(Boolean).join(' / ') || 'Mặc định';
      return `<tr>
        <td class="center">${idx + 1}</td>
        <td>${escapeHtml(item.productName || item.productVariant?.productColor?.product?.name || 'Sản phẩm')}</td>
        <td>${escapeHtml(variantLabel)}</td>
        <td class="center">${qty}</td>
        <td class="num">${formatVnd(unitPrice)}</td>
        <td class="num">${formatVnd(unitPrice * qty)}</td>
      </tr>`;
    })
    .join('');

  const bodyHtml = `
    <div class="header">
      <div>
        <div class="brand">MIVA FASHION</div>
        <div class="subtitle">Hệ thống Thương mại Điện tử Thời trang MIVA</div>
      </div>
      <div class="doc-title">
        <h1>Hóa đơn bán hàng</h1>
        <div>Mã đơn: <strong>#${escapeHtml(code)}</strong></div>
        <div>Ngày lập: ${escapeHtml(formatDateTime(order.createdAt))}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div>
        <div class="meta-row"><span class="meta-label">Khách hàng:</span> ${escapeHtml(order.receiverName || order.client?.fullName || 'Khách hàng MIVA')}</div>
        <div class="meta-row"><span class="meta-label">Số điện thoại:</span> ${escapeHtml(order.receiverPhone || order.client?.phone || '—')}</div>
        <div class="meta-row"><span class="meta-label">Địa chỉ giao hàng:</span> ${escapeHtml(order.shippingAddress || '—')}</div>
      </div>
      <div>
        <div class="meta-row"><span class="meta-label">Gian hàng:</span> ${escapeHtml(order.vendor?.storeName || order.vendor?.fullName || 'Sàn MIVA')}</div>
        <div class="meta-row"><span class="meta-label">Trạng thái đơn:</span> ${escapeHtml(order.status || '—')}</div>
        <div class="meta-row"><span class="meta-label">Thanh toán:</span> ${escapeHtml((order.payment?.method || 'COD').toUpperCase())} (${escapeHtml(order.payment?.status || 'pending')})</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="center" style="width:44px">STT</th>
          <th>Tên sản phẩm</th>
          <th>Phân loại</th>
          <th class="center" style="width:64px">SL</th>
          <th class="num" style="width:120px">Đơn giá</th>
          <th class="num" style="width:130px">Thành tiền</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml || '<tr><td colspan="6" class="center">Không có sản phẩm</td></tr>'}
      </tbody>
    </table>

    <div class="summary-box">
      <div class="summary-line"><span>Tạm tính:</span><strong>${formatVnd(subtotal)}</strong></div>
      ${productPromo > 0 ? `<div class="summary-line"><span>Giảm KM Sản phẩm (Tầng 1):</span><span>-${formatVnd(productPromo)}</span></div>` : ''}
      ${invoiceTier > 0 ? `<div class="summary-line"><span>Giảm Mức tiền Hóa đơn (Tầng 2):</span><span>-${formatVnd(invoiceTier)}</span></div>` : ''}
      ${voucherDisc > 0 ? `<div class="summary-line"><span>Giảm Voucher (Tầng 3):</span><span>-${formatVnd(voucherDisc)}</span></div>` : ''}
      ${totalDiscount > 0 && productPromo === 0 && invoiceTier === 0 && voucherDisc === 0 ? `<div class="summary-line"><span>Tổng giảm giá:</span><span>-${formatVnd(totalDiscount)}</span></div>` : ''}
      <div class="summary-line"><span>Phí vận chuyển:</span><span>${formatVnd(shippingFee)}</span></div>
      <div class="summary-total"><span>TỔNG THANH TOÁN:</span><span>${formatVnd(total)}</span></div>
    </div>

    <div class="footer">
      <div>Xuất lúc: ${escapeHtml(formatDateTime(new Date()))}</div>
      <div>Cảm ơn quý khách đã mua sắm tại MIVA Fashion!</div>
    </div>
  `;

  return openPrintWindow(`HoaDon_${code}`, bodyHtml, options?.onBlocked);
}

export function printAnalyticsReportPdf(reportData, options = {}) {
  if (!reportData) return;
  const year = reportData.year || new Date().getFullYear();
  const periodLabel =
    reportData.period === 'all'
      ? 'Toàn bộ thời gian'
      : reportData.period === 'year'
        ? `Cả năm ${year}`
        : reportData.period === 'quarter'
          ? reportData.quarter === 'all'
            ? `Cả 4 quý năm ${year}`
            : `Quý ${reportData.quarter ?? 3}/${year}`
          : reportData.period === 'month'
            ? reportData.month
              ? `Tháng ${reportData.month}/${year}`
              : `Theo tháng (${year})`
            : reportData.period === 'week'
              ? `Tuần gần nhất (${year})`
              : reportData.period === 'custom' && reportData.dateRange
                ? `${formatDateTime(reportData.dateRange.startDate)} - ${formatDateTime(reportData.dateRange.endDate)}`
                : reportData.period || 'Toàn bộ thời gian';
  const s = reportData.summary || {};
  const top5Q = reportData.top5ProductsByQuarter?.products || [];
  const byQuarter = reportData.statisticsTables?.byQuarter || [];
  const topCustomers = reportData.topCustomersBySpend || [];

  const qRows = byQuarter
    .map(
      (r) => `<tr>
        <td>${escapeHtml(r.label)}</td>
        <td class="center">${r.totalOrders ?? r.ordersCount ?? 0}</td>
        <td class="center">${r.completedOrders ?? 0}</td>
        <td class="num">${formatVnd(r.discountAmount ?? 0)}</td>
        <td class="num">${formatVnd(r.totalAmount ?? r.gmv ?? 0)}</td>
      </tr>`,
    )
    .join('');

  const top5Rows = top5Q
    .map(
      (p) => `<tr>
        <td class="center">#${p.rank}</td>
        <td>${escapeHtml(p.productName)}</td>
        <td class="num">${formatVnd(p.q1)}</td>
        <td class="num">${formatVnd(p.q2)}</td>
        <td class="num">${formatVnd(p.q3)}</td>
        <td class="num">${formatVnd(p.q4)}</td>
        <td class="num"><strong>${formatVnd(p.totalRevenue)}</strong></td>
      </tr>`,
    )
    .join('');

  const custRows = topCustomers
    .slice(0, 10)
    .map(
      (c, i) => `<tr>
        <td class="center">#${i + 1}</td>
        <td>${escapeHtml(c.name)}</td>
        <td>${escapeHtml(c.email)}</td>
        <td class="center">${c.orderCount ?? 0}</td>
        <td class="center">${c.totalItemsPurchased ?? 0}</td>
        <td class="num"><strong>${formatVnd(c.totalSpend)}</strong></td>
      </tr>`,
    )
    .join('');

  const bodyHtml = `
    <div class="header">
      <div>
        <div class="brand">MIVA FASHION — BÁO CÁO THỐNG KÊ</div>
        <div class="subtitle">Báo cáo tổng hợp doanh thu, tổng chi tiêu và hiệu suất kinh doanh</div>
      </div>
      <div class="doc-title">
        <h1>Báo cáo năm ${escapeHtml(year)}</h1>
        <div>Kỳ lọc: ${escapeHtml(periodLabel)}</div>
        <div>Ngày xuất: ${escapeHtml(formatDateTime(new Date()))}</div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Tổng GMV / Tổng chi KH</div><div class="kpi-value">${formatVnd(s.totalGmv)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Tổng SL đã mua</div><div class="kpi-value">${Number(s.totalItemsPurchased || 0).toLocaleString('vi-VN')} SP</div></div>
      <div class="kpi-card"><div class="kpi-label">Doanh thu sàn</div><div class="kpi-value">${formatVnd(s.totalAdminRevenue)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Đơn hoàn thành / Tổng</div><div class="kpi-value">${s.completedOrdersCount || 0} / ${s.totalOrdersCount || 0}</div></div>
    </div>

    <h2>1. Thống kê theo Quý năm ${escapeHtml(year)}</h2>
    <table>
      <thead><tr><th>Quý</th><th class="center">Tổng đơn</th><th class="center">Hoàn thành</th><th class="num">Tổng giảm giá</th><th class="num">Tổng doanh thu / Tổng chi</th></tr></thead>
      <tbody>${qRows || '<tr><td colspan="5" class="center">Chưa có dữ liệu</td></tr>'}</tbody>
    </table>

    <h2>2. Top 5 Sản phẩm — Tổng tiền theo Quý năm ${escapeHtml(year)}</h2>
    <table>
      <thead><tr><th class="center">Hạng</th><th>Sản phẩm</th><th class="num">Q1</th><th class="num">Q2</th><th class="num">Q3</th><th class="num">Q4</th><th class="num">Tổng năm</th></tr></thead>
      <tbody>${top5Rows || '<tr><td colspan="7" class="center">Chưa có dữ liệu</td></tr>'}</tbody>
    </table>

    <h2>3. Top 10 Khách hàng theo Tổng chi tiêu & Tổng mua</h2>
    <table>
      <thead><tr><th class="center">Hạng</th><th>Khách hàng</th><th>Email</th><th class="center">Số đơn</th><th class="center">Tổng mua (SP)</th><th class="num">Tổng chi</th></tr></thead>
      <tbody>${custRows || '<tr><td colspan="6" class="center">Chưa có dữ liệu</td></tr>'}</tbody>
    </table>

    <div class="footer">
      <div>Hệ thống MIVA Fashion — Báo cáo tự động</div>
      <div>Người lập báo cáo: Quản trị viên</div>
    </div>
  `;

  return openPrintWindow(`BaoCaoThongKe_${year}`, bodyHtml, options?.onBlocked);
}
