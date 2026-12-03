/**
 * Thư viện hàm định dạng tiền tệ, ngày giờ và mã định danh dùng chung toàn hệ thống MIVA.
 */

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const dateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const dateOnlyFormatter = new Intl.DateTimeFormat('vi-VN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function formatCurrency(amount) {
  if (amount === undefined || amount === null || Number.isNaN(Number(amount))) {
    return '0 ₫';
  }
  return vndFormatter.format(Number(amount));
}

// Alias tương thích cho các trang gọi formatPrice / formatVND
export const formatPrice = formatCurrency;
export const formatVND = formatCurrency;

export function formatCompactVND(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '0 ₫';
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} tỷ ₫`;
  }
  if (abs >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr ₫`;
  }
  return formatCurrency(num);
}

export function formatDate(dateString, fallback = '') {
  if (!dateString) return fallback;
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return fallback;
  return dateTimeFormatter.format(date);
}

export function formatDateOnly(dateString, fallback = '') {
  if (!dateString) return fallback;
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return fallback;
  return dateOnlyFormatter.format(date);
}

export function normalizeEmployeePermissions(perms, department = '') {
  const raw = perms && typeof perms === 'object' ? perms : {};
  const dept = String(department || '').toLowerCase();
  const isCoord = dept.includes('điều phối') || dept.includes('vendor');
  const isException = dept.includes('sự cố') || dept.includes('ngoại lệ');
  const isShipping = dept.includes('vận chuyển') || dept.includes('giao nhận');

  const orders_read =
    raw.orders_read !== undefined
      ? Boolean(raw.orders_read)
      : raw.orders?.canViewOrders !== undefined
        ? Boolean(raw.orders.canViewOrders)
        : true;
  const orders_confirm =
    raw.orders_confirm !== undefined
      ? Boolean(raw.orders_confirm)
      : raw.orders?.canConfirmOrder !== undefined
        ? Boolean(raw.orders.canConfirmOrder)
        : isCoord;
  const orders_dispatch =
    raw.orders_dispatch !== undefined
      ? Boolean(raw.orders_dispatch)
      : raw.orders?.canTransferToVendor !== undefined
        ? Boolean(raw.orders.canTransferToVendor)
        : isCoord;
  const orders_reject =
    raw.orders_reject !== undefined
      ? Boolean(raw.orders_reject)
      : raw.orders?.canRejectUnconfirmed !== undefined
        ? Boolean(raw.orders.canRejectUnconfirmed)
        : isException;
  const orders_issue_handle =
    raw.orders_issue_handle !== undefined
      ? Boolean(raw.orders_issue_handle)
      : raw.orders?.canHandleExceptions !== undefined
        ? Boolean(raw.orders.canHandleExceptions)
        : isException;
  const shipping_manage =
    raw.shipping_manage !== undefined
      ? Boolean(raw.shipping_manage)
      : raw.shipping?.canManageShipments !== undefined
        ? Boolean(raw.shipping.canManageShipments)
        : isShipping;

  return {
    ...raw,
    orders_read,
    orders_confirm,
    orders_dispatch,
    orders_reject,
    orders_issue_handle,
    shipping_manage,
    orders: {
      ...(raw.orders || {}),
      canViewOrders: orders_read,
      canConfirmOrder: orders_confirm,
      canTransferToVendor: orders_dispatch,
      canRejectUnconfirmed: orders_reject,
      canHandleExceptions: orders_issue_handle,
    },
    shipping: {
      ...(raw.shipping || {}),
      canManageShipments: shipping_manage,
    },
  };
}

export const formatDateTime = formatDate;

export function formatShortOrderCode(codeOrId, length = 6) {
  const raw = String(codeOrId || '').replace(/^#/, '').trim();
  if (!raw) return '—';
  return raw.length > length ? raw.slice(-length) : raw;
}

export function formatVendorCode(vendorId, existingCode) {
  if (existingCode) return existingCode;
  if (!vendorId) return 'VND-SYSTEM';
  return `VND-${String(vendorId).slice(0, 8).toUpperCase()}`;
}

export function addDaysToDateInput(days) {
  const d = new Date();
  d.setDate(d.getDate() + Number(days || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

