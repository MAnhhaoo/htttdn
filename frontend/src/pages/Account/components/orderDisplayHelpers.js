export const STATUS_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'shipping', label: 'Đang giao' },
  { key: 'completed', label: 'Hoàn thành' },
  { key: 'cancelled', label: 'Đã hủy' },
];

export function matchesOrderTab(order, tabKey) {
  if (tabKey === 'all') return true;
  const subs = order.subOrders || [order];
  if (tabKey === 'pending') return subs.some((so) => so.status === 'pending');
  if (tabKey === 'shipping') {
    return subs.some((so) => ['confirmed', 'processing', 'shipping'].includes(so.status));
  }
  if (tabKey === 'completed') return subs.some((so) => so.status === 'completed');
  if (tabKey === 'cancelled') return subs.some((so) => so.status === 'cancelled');
  return true;
}

export function getStatusColor(status) {
  switch (status) {
    case 'pending':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-500 dark:border-yellow-700/50';
    case 'confirmed':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-700/50';
    case 'processing':
      return 'bg-primary/15 text-primary-dark border-primary/30 dark:bg-primary/20 dark:text-primary dark:border-primary/40';
    case 'shipping':
      return 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:border-purple-700/50';
    case 'completed':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-700/50';
    case 'cancelled':
      return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-700/50';
    case 'mixed':
      return 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-900/30 dark:text-teal-400 dark:border-teal-700/50';
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
  }
}

export function getStatusText(status) {
  switch (status) {
    case 'pending':
      return 'Chờ xác nhận';
    case 'confirmed':
      return 'Đã xác nhận';
    case 'processing':
      return 'Người bán đang chuẩn bị hàng';
    case 'shipping':
      return 'Đang giao hàng';
    case 'completed':
      return 'Đã giao thành công';
    case 'cancelled':
      return 'Đã hủy đơn';
    case 'mixed':
      return 'Nhiều trạng thái';
    default:
      return status;
  }
}

export function getPaymentMethodText(method) {
  const normalized = String(method || '').toLowerCase();
  switch (normalized) {
    case 'cod':
      return 'Thanh toán khi nhận hàng (COD)';
    case 'credit_card':
      return 'Thẻ tín dụng / Ghi nợ';
    case 'momo':
      return 'Ví MoMo';
    case 'vnpay':
      return 'VNPay';
    case 'bank_transfer':
      return 'Chuyển khoản ngân hàng';
    case 'pay_later':
      return 'Thanh toán trả sau';
    default:
      return method || 'Thanh toán khi nhận hàng';
  }
}

export function getCancelRefundState(orderObj) {
  let pending = null;
  let decision = null;
  const chronological = [...(orderObj?.statusHistory || [])].sort(
    (a, b) => new Date(a?.createdAt || 0).getTime() - new Date(b?.createdAt || 0).getTime(),
  );
  for (const h of chronological) {
    const note = h.note || '';
    if (note.startsWith('[YÊU CẦU HỦY & HOÀN TIỀN]')) {
      pending = {
        status: 'pending',
        type: 'cancel_refund',
        reason: note.replace('[YÊU CẦU HỦY & HOÀN TIỀN]', '').trim(),
      };
      decision = null;
    } else if (note.startsWith('[YÊU CẦU HOÀN TIỀN]')) {
      pending = {
        status: 'pending',
        type: 'refund',
        reason: note.replace('[YÊU CẦU HOÀN TIỀN]', '').trim(),
      };
      decision = null;
    } else if (
      note.startsWith('[CHẤP NHẬN HỦY & HOÀN TIỀN]') ||
      note.startsWith('[CHẤP NHẬN HOÀN TIỀN]')
    ) {
      decision = { status: 'approved', note };
      pending = null;
    } else if (note.startsWith('[TỪ CHỐI YÊU CẦU HOÀN TIỀN]')) {
      decision = {
        status: 'rejected',
        note: note.replace('[TỪ CHỐI YÊU CẦU HOÀN TIỀN]', '').trim(),
      };
      pending = null;
    }
  }
  return pending || decision;
}
