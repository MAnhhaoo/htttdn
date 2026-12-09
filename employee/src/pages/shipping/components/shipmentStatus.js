// Cấu hình nhãn & màu trạng thái vận đơn dùng chung cho bảng Main và panel Sub
export const SHIPMENT_STATUS_CONFIG = {
  pending: {
    label: 'Chờ tiếp nhận',
    badge:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  assigned: {
    label: 'Đã phân công',
    badge:
      'bg-[#EEF5F1] text-[#1A3A2C] border-[#B9D6C6] dark:bg-[#1A3A2C]/50 dark:text-[#8BBAA1] dark:border-[#2A5C4A]',
  },
  picking_up: {
    label: 'Đang lấy hàng',
    badge:
      'bg-[#FBF7EC] text-[#8C6B1F] border-[#E6D39A] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E] dark:border-[#C9A84C]/35',
  },
  in_transit: {
    label: 'Đang luân chuyển',
    badge:
      'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  },
  out_for_delivery: {
    label: 'Đang giao hàng',
    badge:
      'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
  },
  delivered: {
    label: 'Giao thành công',
    badge:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  failed: {
    label: 'Giao thất bại',
    badge:
      'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
  returned: {
    label: 'Đã hoàn hàng',
    badge:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

// Nhãn tiến độ đóng gói của Vendor (fulfillmentStatus) hiển thị ở panel chi tiết
export const FULFILLMENT_STATUS_CONFIG = {
  pending: {
    label: 'Chờ Vendor tiếp nhận',
    badge: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
  },
  confirmed: {
    label: 'Vendor đã nhận đơn (Chờ đóng gói)',
    badge: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35',
  },
  processing: {
    label: 'Vendor đang đóng gói hàng',
    badge: 'text-[#1A3A2C] dark:text-[#8BBAA1] bg-[#EEF5F1] dark:bg-[#1A3A2C]/45 border-[#B9D6C6] dark:border-[#2A5C4A]',
  },
  ready_for_pickup: {
    label: 'Đã đóng gói - Sẵn sàng bàn giao',
    badge: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35',
  },
  shipping: {
    label: 'Đã bàn giao bưu tá',
    badge: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-500/15 border-teal-200 dark:border-teal-500/35',
  },
};

export function getShipmentStatusConfig(status) {
  return (
    SHIPMENT_STATUS_CONFIG[status] || {
      label: status || '—',
      badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300',
    }
  );
}

// Bưu tá chỉ được tiếp nhận khi Vendor đã đóng gói xong (hoặc đơn của kho tổng sàn)
export function isShipmentVendorReady(shipment) {
  const order = shipment?.order;
  return (
    !order?.vendorId ||
    order.fulfillmentStatus === 'ready_for_pickup' ||
    order.fulfillmentStatus === 'shipping' ||
    order.fulfillmentStatus === 'delivered'
  );
}

export function formatShipmentDateTime(dateInput) {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${min}`;
}
