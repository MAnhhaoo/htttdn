import { formatShortOrderCode, formatVendorCode } from '@shared/utils/formatHelpers';
import {
  groupOrdersByCheckoutBatch,
  computeBatchOrderFinancials,
} from '@shared/utils/orderBatchHelpers';

export {
  formatShortOrderCode,
  formatVendorCode,
  groupOrdersByCheckoutBatch,
  computeBatchOrderFinancials,
};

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
      email: directVendor?.email || '',
      code: formatVendorCode(directVendorId, directVendor?.vendorCode),
      phone: directVendor?.phone || '0900000000',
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
        email: v?.email || '',
        code: formatVendorCode(vId, v?.vendorCode),
        phone: v?.phone || '0900000000',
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
    receiverPhone: item.receiverPhone || '0900000000',
    shippingAddress: item.shippingAddress || 'Việt Nam',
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
      (item.assignedEmployee && !item.assignedEmployee.department?.includes('Sự cố')
        ? item.assignedEmployee
        : null) ||
      item.statusHistory?.find((h) => h.employee && h.employee?.department?.includes('Điều phối'))
        ?.employee ||
      null,
    assignedCarrier:
      item.shipments?.find((s) => s.carrier)?.carrier ||
      item.statusHistory
        ?.slice()
        .reverse()
        .find(
          (h) =>
            h.employee &&
            (h.employee?.department?.includes('Vận chuyển') ||
              h.employee?.department?.includes('Giao nhận')),
        )?.employee ||
      null,
    exceptionEmployee:
      (item.assignedEmployee && item.assignedEmployee.department?.includes('Sự cố')
        ? item.assignedEmployee
        : null) ||
      item.statusHistory
        ?.slice()
        .reverse()
        .find((h) => h.employee && h.employee?.department?.includes('Sự cố'))?.employee ||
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
        .find((h) => h.employee && h.employee?.department?.includes('Sự cố'))?.employee;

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
          vendorEmail: vend?.email || null,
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
