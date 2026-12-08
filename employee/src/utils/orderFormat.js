import { formatShortOrderCode, formatVendorCode } from '@shared/utils/formatHelpers';
import {
  groupOrdersByCheckoutBatch,
  computeBatchOrderFinancials,
} from '@shared/utils/orderBatchHelpers';
import {
  isCoordinatorDepartment,
  isExceptionDepartment,
  isShippingDepartment,
} from './departmentHelpers';

export {
  formatShortOrderCode,
  formatVendorCode,
  groupOrdersByCheckoutBatch,
  computeBatchOrderFinancials,
};

export const ORDER_STATUS_CONFIG = {
  pending: {
    label: 'Chờ xác nhận',
    color:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  confirmed: {
    label: 'Đã xác nhận',
    color:
      'bg-[#EEF5F1] text-[#1A3A2C] border-[#B9D6C6] dark:bg-[#1A3A2C]/50 dark:text-[#8BBAA1] dark:border-[#2A5C4A]',
  },
  processing: {
    label: 'Đang xử lý',
    color:
      'bg-[#FBF7EC] text-[#8C6B1F] border-[#E6D39A] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E] dark:border-[#C9A84C]/35',
  },
  shipping: {
    label: 'Đang vận chuyển',
    color:
      'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  },
  completed: {
    label: 'Đã hoàn thành',
    color:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  cancelled: {
    label: 'Đã hủy / Từ chối',
    color:
      'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
};

export function formatOrderStatus(status) {
  if (!status) return 'Khởi tạo';
  const key = String(status).toLowerCase();
  return ORDER_STATUS_CONFIG[key]?.label || status;
}

const PAYMENT_METHOD_LABELS = {
  cod: 'Thanh toán khi nhận hàng',
  bank_transfer: 'Chuyển khoản ngân hàng',
  vnpay: 'Cổng thanh toán VNPay',
  momo: 'Ví MoMo',
  zalopay: 'Ví ZaloPay',
  credit_card: 'Thẻ tín dụng / Ghi nợ',
  pay_later: 'Thanh toán trả sau',
};

const PAYMENT_METHOD_SHORT_LABELS = {
  cod: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
  vnpay: 'VNPay',
  momo: 'MoMo',
  zalopay: 'ZaloPay',
  credit_card: 'Thẻ tín dụng',
  pay_later: 'Trả sau',
};

export function formatPaymentMethod(method) {
  const key = String(method || '').toLowerCase();
  return PAYMENT_METHOD_LABELS[key] || 'Thanh toán trực tuyến';
}

export function formatPaymentMethodShort(method) {
  const key = String(method || '').toLowerCase();
  return PAYMENT_METHOD_SHORT_LABELS[key] || 'Trực tuyến';
}

export function formatPaymentStatus(status) {
  const key = String(status || '').toLowerCase();
  const map = {
    paid: 'Đã thanh toán',
    refunded: 'Đã hoàn tiền',
    cancelled: 'Đã hủy thanh toán',
    failed: 'Thanh toán thất bại',
    pending: 'Chờ thu tiền',
  };
  return map[key] || 'Chờ thu tiền';
}

export function isValidPhone(phone) {
  if (!phone) return false;
  const trimmed = String(phone).trim();
  if (!trimmed || trimmed === 'Chưa cập nhật') return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 8;
}

export function formatTelHref(phone) {
  return `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;
}

// Map real backend order to employee UI representation
export const formatOrder = (item) => {
  if (!item) return null;

  // Collect real vendor from order.vendor and order details
  const orderVendorsMap = new Map();

  const directVendor = item.vendor;
  const directVendorId = directVendor?.id || item.vendorId;
  if (directVendorId) {
    orderVendorsMap.set(directVendorId, {
      id: directVendorId,
      name:
        directVendor?.storeName ||
        directVendor?.fullName ||
        `Gian hàng đối tác (${directVendorId.slice(0, 8)})`,
      storeName: directVendor?.storeName || directVendor?.fullName || 'Gian hàng đối tác',
      code: formatVendorCode(directVendorId, directVendor?.vendorCode),
      phone: directVendor?.phone || '',
      region: directVendor?.address || 'Kho hàng đối tác MIVA',
      slaHours: 12,
      avatarUrl: directVendor?.avatarUrl,
    });
  }

  (item.details || []).forEach((d) => {
    const v = d.productVariant?.productColor?.product?.vendor;
    const vId = v?.id || d.productVariant?.productColor?.product?.vendorId;
    if (vId && !orderVendorsMap.has(vId)) {
      orderVendorsMap.set(vId, {
        id: vId,
        name: v?.storeName || v?.fullName || `Gian hàng đối tác (${vId.slice(0, 8)})`,
        storeName: v?.storeName || v?.fullName || 'Gian hàng đối tác',
        code: formatVendorCode(vId, v?.vendorCode),
        phone: v?.phone || '',
        region: v?.address || 'Kho hàng đối tác MIVA',
        slaHours: 12,
        avatarUrl: v?.avatarUrl,
      });
    }
  });

  const orderVendors = Array.from(orderVendorsMap.values());
  const primaryVendor = orderVendors[0] || null;

  const processingEntry = (item.statusHistory || [])
    .slice()
    .reverse()
    .find((h) => h.toStatus === 'processing');
  const transferredAt = processingEntry?.createdAt || item.updatedAt || item.createdAt;
  const vendorElapsedHours = transferredAt
    ? Math.max(0, (Date.now() - new Date(transferredAt).getTime()) / (1000 * 3600))
    : 0;
  const isVendorSlaWarning = item.status === 'processing' && vendorElapsedHours > 6;

  const assignedVendor = primaryVendor
    ? {
        ...primaryVendor,
        vendorStatus:
          item.status === 'processing'
            ? 'Đang chuẩn bị kiện hàng'
            : item.status === 'shipping'
              ? 'Đã bàn giao vận chuyển'
              : 'Đang xử lý xuất kho',
        transferredAt,
        elapsedHours: vendorElapsedHours,
        isSlaWarning: isVendorSlaWarning,
        slaDeadline: new Date(
          new Date(transferredAt || item.createdAt).getTime() +
            (primaryVendor.slaHours || 12) * 3600 * 1000,
        ).toISOString(),
      }
    : null;

  // Region inference
  const address = (item.shippingAddress || '').toLowerCase();
  const northKeywords = [
    'hà nội',
    'hải phòng',
    'quảng ninh',
    'bắc ninh',
    'bắc giang',
    'hải dương',
    'hưng yên',
    'nam định',
    'thái bình',
    'vĩnh phúc',
    'thái nguyên',
    'phú thọ',
    'ninh bình',
    'hà nam',
    'lào cai',
    'miền bắc',
  ];
  const centralKeywords = [
    'đà nẵng',
    'huế',
    'nha trang',
    'khánh hòa',
    'quảng nam',
    'quảng ngãi',
    'bình định',
    'quy nhơn',
    'nghệ an',
    'vinh',
    'thanh hóa',
    'hà tĩnh',
    'quảng bình',
    'quảng trị',
    'phú yên',
    'đắk lắk',
    'lâm đồng',
    'đà lạt',
    'miền trung',
  ];
  const region = northKeywords.some((kw) => address.includes(kw))
    ? 'region_north'
    : centralKeywords.some((kw) => address.includes(kw))
      ? 'region_central'
      : 'region_south';

  return {
    id: item.id,
    batchCode: item.batchCode || null,
    orderCode: item.orderCode || item.id,
    shortOrderCode: formatShortOrderCode(item.orderCode || item.id),
    clientId: item.clientId,
    receiverName: item.receiverName || 'Khách hàng',
    receiverPhone: item.receiverPhone || '',
    shippingAddress: item.shippingAddress || 'Chưa cập nhật địa chỉ',
    region,
    status: item.status,
    subtotalAmount: Number(item.subtotalAmount) || 0,
    discountAmount: Number(item.discountAmount) || 0,
    shippingFee: Number(item.shippingFee) || 0,
    totalAmount: Number(item.totalAmount) || 0,
    paymentMethod: item.payment?.method || 'cod',
    paymentStatus: item.payment?.status || 'pending',
    notes: item.notes || '',
    createdAt: item.createdAt,
    orderVendors,
    assignedVendor,
    vendorElapsedHours,
    isVendorSlaWarning,
    vendorSlaDeadline: assignedVendor?.slaDeadline || null,
    shipments: item.shipments || [],
    refundRequest: (() => {
      let pending = null;
      let decision = null;
      const chronological = [...(item.statusHistory || [])].sort(
        (a, b) => new Date(a?.createdAt || 0).getTime() - new Date(b?.createdAt || 0).getTime(),
      );
      for (const h of chronological) {
        const note = h.note || '';
        if (note.startsWith('[YÊU CẦU HỦY & HOÀN TIỀN]')) {
          pending = {
            status: 'pending',
            type: 'cancel_refund',
            reason: note.replace('[YÊU CẦU HỦY & HOÀN TIỀN]', '').trim(),
            requestedAt: h.createdAt,
          };
          decision = null;
        } else if (note.startsWith('[YÊU CẦU HOÀN TIỀN]')) {
          pending = {
            status: 'pending',
            type: 'refund',
            reason: note.replace('[YÊU CẦU HOÀN TIỀN]', '').trim(),
            requestedAt: h.createdAt,
          };
          decision = null;
        } else if (
          note.startsWith('[CHẤP NHẬN HỦY & HOÀN TIỀN]') ||
          note.startsWith('[CHẤP NHẬN HOÀN TIỀN]')
        ) {
          decision = { status: 'approved', note, decidedAt: h.createdAt };
          pending = null;
        } else if (note.startsWith('[TỪ CHỐI YÊU CẦU HOÀN TIỀN]')) {
          decision = {
            status: 'rejected',
            note: note.replace('[TỪ CHỐI YÊU CẦU HOÀN TIỀN]', '').trim(),
            decidedAt: h.createdAt,
          };
          pending = null;
        }
      }
      return pending || decision;
    })(),
    assignedEmployee: item.assignedEmployee || null,
    handlingEmployee:
      (item.assignedEmployee && !isExceptionDepartment(item.assignedEmployee.department)
        ? item.assignedEmployee
        : null) ||
      item.statusHistory?.find((h) => h.employee && isCoordinatorDepartment(h.employee?.department))
        ?.employee ||
      null,
    assignedCarrier:
      item.shipments?.find((s) => s.carrier)?.carrier ||
      item.statusHistory
        ?.slice()
        .reverse()
        .find((h) => h.employee && isShippingDepartment(h.employee?.department))?.employee ||
      null,
    exceptionEmployee:
      (item.assignedEmployee && isExceptionDepartment(item.assignedEmployee.department)
        ? item.assignedEmployee
        : null) ||
      item.statusHistory
        ?.slice()
        .reverse()
        .find((h) => h.employee && isExceptionDepartment(h.employee?.department))?.employee ||
      null,
    exception: (() => {
      const hasIncidentHistory = item.statusHistory?.some(
        (h) =>
          h.note?.includes('[Sự cố') ||
          h.note?.includes('[Chuyển Ban Xử lý Sự cố]') ||
          h.note?.includes('[Chuyển tiếp Admin') ||
          h.note?.includes('[Xử lý sự cố'),
      );
      const hasFailedShipment = item.shipments?.some(
        (s) => s.status === 'failed' || s.status === 'returned',
      );
      const isCancelled = item.status === 'cancelled';
      const excEmp = item.statusHistory
        ?.slice()
        .reverse()
        .find((h) => h.employee && isExceptionDepartment(h.employee?.department))?.employee;

      if (hasIncidentHistory || hasFailedShipment || isCancelled || excEmp) {
        return {
          type: isCancelled
            ? 'ORDER_CANCELLED'
            : hasFailedShipment
              ? 'DELIVERY_FAILED'
              : 'ORDER_INCIDENT',
          title: isCancelled
            ? 'Đơn hàng đã bị hủy / Cần xử lý hoàn'
            : hasFailedShipment
              ? 'Sự cố vận đơn / Giao hàng thất bại'
              : 'Sự cố phát sinh cần xử lý',
          severity: 'high',
          reportedBy: excEmp ? `${excEmp.fullName} (${excEmp.employeeCode})` : 'Hệ thống MIVA',
          status: isCancelled ? 'cancelled' : 'incident',
          suggestedAction: excEmp
            ? `Chuyên viên ${excEmp.fullName} (Bộ phận Xử lý Sự cố & Ngoại lệ Đơn) đang thụ lý`
            : 'Chuyển Bộ phận Xử lý Sự cố & Ngoại lệ Đơn xử lý',
        };
      }
      return null;
    })(),
    details:
      item.details?.map((d) => {
        const prod = d.productVariant?.productColor?.product;
        const vend = prod?.vendor;
        const vId = vend?.id || prod?.vendorId || null;
        return {
          id: d.id,
          productName: d.productName || prod?.name || 'Sản phẩm',
          vendorId: vId,
          vendorCode: vId ? formatVendorCode(vId, vend?.vendorCode) : null,
          vendorName: vend?.storeName || vend?.fullName || 'Gian hàng đối tác',
          colorName: d.colorName || d.productVariant?.productColor?.color || 'Màu tiêu chuẩn',
          sizeName: d.sizeName || d.productVariant?.size || 'Freesize',
          quantity: d.quantity || 1,
          price: Number(d.price) || 0,
          imageUrl:
            d.imageUrl ||
            d.productVariant?.productColor?.imageUrls?.[0] ||
            'https://images.unsplash.com/photo-1581655353564-df123a1eb820?w=500&auto=format&fit=crop&q=60',
        };
      }) || [],
    statusHistory:
      item.statusHistory?.map((h) => ({
        id: h.id,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        employeeId: h.employeeId || h.employee?.id || null,
        employee: h.employee || null,
        actorRole:
          h.employeeId || h.employee || h.note?.includes('[Nhân viên')
            ? 'Nhân viên'
            : h.adminId
              ? 'Admin'
              : h.vendorId
                ? 'Vendor'
                : h.clientId
                  ? 'Khách hàng'
                  : 'Hệ thống',
        actorName: h.employee?.fullName
          ? `${h.employee.fullName}${h.employee.employeeCode ? ` (${h.employee.employeeCode})` : ''}`
          : h.note?.includes('[Nhân viên')
            ? 'Nhân viên xử lý'
            : 'Thành viên hệ thống',
        note: h.note || '',
        createdAt: h.createdAt,
      })) || [],
  };
};
