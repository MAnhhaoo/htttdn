import { Printer } from 'lucide-react';
import { Button, Modal, useToast } from '../../../components/ui';
import { formatCurrency, formatShortOrderCode } from '../../../utils/formatHelpers';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openPackingSlipPrintWindow(vendorOrder, storeName, onBlocked) {
  const win = window.open('', '_blank', 'width=880,height=740');
  if (!win) {
    onBlocked?.(
      'Trình duyệt đang chặn cửa sổ in (Pop-up). Vui lòng cho phép pop-up để in phiếu đóng gói.',
    );
    return;
  }

  const shortCode = formatShortOrderCode(
    vendorOrder.orderCode || vendorOrder.order?.orderCode || vendorOrder.orderId,
  );
  const fullCode = vendorOrder.orderCode || vendorOrder.order?.orderCode || vendorOrder.id;
  const trackingNumber = vendorOrder.shipment?.trackingNumber || 'MIVA-EXPRESS';
  const carrierName = vendorOrder.shipment?.carrier?.fullName || 'Bưu tá MIVA';
  const rowsHtml = (vendorOrder.details || [])
    .map((d) => {
      const variantLabel = [d.colorName, d.sizeName ? `Size ${d.sizeName}` : '']
        .filter(Boolean)
        .join(' • ');
      return `<tr>
        <td class="center"><span class="checkbox"></span></td>
        <td><strong>${escapeHtml(d.productName)}</strong></td>
        <td>${escapeHtml(variantLabel || 'Mặc định')}</td>
        <td class="center"><strong>${escapeHtml(d.quantity)}</strong></td>
        <td class="num">${escapeHtml(formatCurrency(d.price))}</td>
      </tr>`;
    })
    .join('');

  win.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>PhieuDongGoi_${escapeHtml(shortCode)}</title>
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
      margin-bottom: 16px;
    }
    .header h1 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.3px; }
    .subtitle { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 1px; margin-top: 2px; }
    .code-box { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .code-main { font-size: 14px; font-weight: 800; color: #1a3a2c; }
    .code-sub { font-size: 11px; color: #64748b; margin-top: 2px; }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px 14px;
      margin-bottom: 18px;
      font-size: 12px;
    }
    .meta-grid p { margin: 4px 0; }
    .label { color: #64748b; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.6px; margin: 0 0 8px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .center { text-align: center; }
    .num { text-align: right; white-space: nowrap; }
    .checkbox {
      display: inline-block;
      width: 14px;
      height: 14px;
      border: 1.5px solid #475569;
      border-radius: 2px;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      text-align: center;
      margin-top: 28px;
      font-size: 12px;
    }
    .sig-title { font-weight: 700; margin: 0; }
    .sig-note { font-size: 11px; color: #64748b; font-style: italic; margin: 4px 0 60px; }
    .no-print { text-align: right; margin-bottom: 12px; }
    .btn-print {
      background: #1a3a2c; color: #fff; border: none; padding: 8px 16px;
      border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 12px;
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
  <div class="header">
    <div>
      <h1>PHIẾU ĐÓNG GÓI KIỆN HÀNG</h1>
      <div class="subtitle">SÀN THƯƠNG MẠI ĐIỆN TỬ MIVA</div>
    </div>
    <div class="code-box">
      <div class="code-main">Đơn hàng: #${escapeHtml(shortCode)}</div>
      <div class="code-sub">Mã hệ thống: ${escapeHtml(fullCode)}</div>
    </div>
  </div>
  <div class="meta-grid">
    <div>
      <p><span class="label">Đơn vị gửi:</span> <strong>${escapeHtml(storeName || 'Shop đối tác MIVA')}</strong></p>
      <p><span class="label">Mã vận đơn:</span> <strong>${escapeHtml(trackingNumber)}</strong></p>
      <p><span class="label">Ngày in phiếu:</span> ${escapeHtml(new Date().toLocaleDateString('vi-VN'))}</p>
    </div>
    <div>
      <p><span class="label">Đơn vị vận chuyển:</span> <strong>MIVA Express (Nội bộ)</strong></p>
      <p><span class="label">Bưu tá tiếp nhận:</span> ${escapeHtml(carrierName)}</p>
      <p><span class="label">Địa chỉ giao:</span> Khách hàng MIVA (Bảo mật)</p>
    </div>
  </div>
  <h2>Danh mục hàng hóa đóng gói:</h2>
  <table>
    <thead>
      <tr>
        <th class="center" style="width:40px">✓</th>
        <th>Tên sản phẩm</th>
        <th>Phân loại</th>
        <th class="center" style="width:56px">SL</th>
        <th class="num" style="width:120px">Đơn giá</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="5" class="center">Không có sản phẩm</td></tr>'}
    </tbody>
  </table>
  <div class="signatures">
    <div>
      <p class="sig-title">ĐẠI DIỆN SHOP ĐÓNG GÓI</p>
      <p class="sig-note">(Ký và ghi rõ họ tên)</p>
    </div>
    <div>
      <p class="sig-title">BƯU TÁ MIVA NHẬN KIỆN</p>
      <p class="sig-note">(Ký và ghi rõ họ tên)</p>
    </div>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
  win.document.close();
}

export default function PackingSlipPrintModal({ vendorOrder, storeName, isOpen, onClose }) {
  const { toast } = useToast();
  if (!vendorOrder) return null;

  const handlePrint = () => {
    openPackingSlipPrintWindow(vendorOrder, storeName, (msg) => toast.error(msg));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Phiếu Đóng Gói & Bàn Giao Kiện Hàng MIVA"
      maxWidth="max-w-2xl"
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          <span className="text-xs text-slate-400">Biểu mẫu bàn giao tiêu chuẩn MIVA Express</span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              Đóng
            </Button>
            <Button
              onClick={handlePrint}
              className="bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              In Phiếu Đóng Gói
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5 text-slate-800 dark:text-slate-100 p-2">
        <div className="border-b-2 border-slate-900 dark:border-slate-200 pb-3 flex justify-between items-start gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">PHIẾU ĐÓNG GÓI KIỆN HÀNG</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest mt-0.5">
              SÀN THƯƠNG MẠI ĐIỆN TỬ MIVA
            </p>
          </div>
          <div className="text-right">
            <p
              className="font-mono font-bold text-sm text-indigo-700 dark:text-indigo-400"
              title={vendorOrder.orderCode || vendorOrder.order?.orderCode}
            >
              Đơn hàng: #{formatShortOrderCode(vendorOrder.orderCode || vendorOrder.order?.orderCode || vendorOrder.orderId)}
            </p>
            <p className="text-[11px] text-slate-400 font-mono">
              Mã hệ thống: {vendorOrder.orderCode || vendorOrder.order?.orderCode || vendorOrder.id}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-lg border border-slate-200 dark:border-slate-700">
          <div className="space-y-1">
            <p>
              <span className="text-slate-500 dark:text-slate-400">Đơn vị gửi:</span>{' '}
              <span className="font-bold">{storeName || 'Shop đối tác MIVA'}</span>
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">Mã vận đơn:</span>{' '}
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {vendorOrder.shipment?.trackingNumber || 'MIVA-EXPRESS'}
              </span>
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">Ngày in phiếu:</span>{' '}
              {new Date().toLocaleDateString('vi-VN')}
            </p>
          </div>
          <div className="space-y-1">
            <p>
              <span className="text-slate-500 dark:text-slate-400">Đơn vị vận chuyển:</span>{' '}
              <span className="font-bold">MIVA Express (Nội bộ)</span>
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">Bưu tá tiếp nhận:</span>{' '}
              {vendorOrder.shipment?.carrier?.fullName || 'Bưu tá MIVA'}
            </p>
            <p>
              <span className="text-slate-500 dark:text-slate-400">Địa chỉ giao:</span> Khách hàng MIVA (Bảo mật)
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <h4 className="text-xs font-bold uppercase tracking-wider mb-2">
            Danh mục hàng hóa đóng gói:
          </h4>
          <table className="w-full text-xs text-left border border-slate-200 dark:border-slate-700">
            <thead className="bg-slate-100 dark:bg-slate-800">
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th className="p-2 w-8 text-center">✓</th>
                <th className="p-2">Tên sản phẩm</th>
                <th className="p-2">Phân loại</th>
                <th className="p-2 text-center">SL</th>
                <th className="p-2 text-right">Đơn giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {(vendorOrder.details || []).map((d, i) => (
                <tr key={d.id || i}>
                  <td className="p-2 text-center">
                    <div className="w-4 h-4 border border-slate-400 rounded-sm mx-auto" />
                  </td>
                  <td className="p-2 font-medium">{d.productName}</td>
                  <td className="p-2 text-slate-500 dark:text-slate-400">
                    {d.colorName} {d.sizeName ? `• Size ${d.sizeName}` : ''}
                  </td>
                  <td className="p-2 text-center font-bold">{d.quantity}</td>
                  <td className="p-2 text-right">{formatCurrency(d.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs">
          <div>
            <p className="font-bold text-slate-700 dark:text-slate-300">ĐẠI DIỆN SHOP ĐÓNG GÓI</p>
            <p className="text-[10px] text-slate-400 italic mt-0.5">(Ký và ghi rõ họ tên)</p>
            <div className="h-16" />
          </div>
          <div>
            <p className="font-bold text-slate-700 dark:text-slate-300">BƯU TÁ MIVA NHẬN KIỆN</p>
            <p className="text-[10px] text-slate-400 italic mt-0.5">(Ký và ghi rõ họ tên)</p>
            <div className="h-16" />
          </div>
        </div>
      </div>
    </Modal>
  );
}
