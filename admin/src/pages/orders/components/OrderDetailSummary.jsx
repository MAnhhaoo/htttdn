import { User, MapPin, FileText, Store } from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatDate } from '../../../utils/formatHelpers';
import { getOrderStatusBadgeVariant, getOrderStatusLabel } from '../../../utils/orderHelpers';

const PAYMENT_METHOD_LABELS = {
  cod: 'Thanh toán khi nhận hàng (COD)',
  momo: 'Ví MoMo',
  vnpay: 'VNPay',
  credit_card: 'Thẻ tín dụng',
  debit_card: 'Thẻ ghi nợ',
  bank_transfer: 'Chuyển khoản ngân hàng',
  wallet: 'Ví điện tử',
};

function getPaymentMethodLabel(method) {
  const key = String(method || 'cod').toLowerCase();
  return PAYMENT_METHOD_LABELS[key] || method || 'Thanh toán khi nhận hàng (COD)';
}

function PaymentStatusBadge({ status }) {
  switch (status) {
    case 'paid':
      return <Badge variant="success">Đã thanh toán</Badge>;
    case 'refunded':
      return <Badge variant="warning">Đã hoàn tiền</Badge>;
    case 'cancelled':
      return <Badge variant="error">Đã hủy thanh toán</Badge>;
    case 'pending':
      return <Badge variant="info">Chờ thanh toán</Badge>;
    case 'failed':
      return <Badge variant="error">Thanh toán lỗi</Badge>;
    default:
      return <Badge variant="default">{status || 'Chưa rõ'}</Badge>;
  }
}

export default function OrderDetailSummary({
  rawOrder,
  order,
  orderVendors,
  fullOrderCode,
  shortOrderCode,
  isMergedGroup,
  selectedSubIndex,
  subOrdersCount,
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3.5 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800">
      <div>
        <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <User className="w-3.5 h-3.5" />
          Thông tin người nhận
        </h4>
        <div className="space-y-1.5 text-xs">
          <p>
            <span className="text-slate-500 dark:text-slate-400">Họ tên:</span>{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {rawOrder.userName || order.client?.fullName || order.receiverName || 'Khách hàng'}
            </span>
          </p>
          {(order.receiverPhone || order.client?.phone) && (
            <p>
              <span className="text-slate-500 dark:text-slate-400">Số ĐT:</span>{' '}
              <span className="font-mono font-medium text-slate-800 dark:text-slate-100">
                {order.receiverPhone || order.client?.phone}
              </span>
            </p>
          )}
          {order.client?.email && (
            <p>
              <span className="text-slate-500 dark:text-slate-400">Email:</span>{' '}
              <span className="font-medium text-slate-800 dark:text-slate-100">{order.client.email}</span>
            </p>
          )}
          <p className="flex items-start gap-1 pt-0.5">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span className="text-slate-800 dark:text-slate-100">{order.shippingAddress || 'Chưa cung cấp địa chỉ'}</span>
          </p>
        </div>
      </div>

      <div className="pt-3 border-t md:pt-0 md:border-t-0 md:pl-4 md:border-l border-slate-200 dark:border-slate-800">
        <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5" />
          Thông tin đơn hàng {isMergedGroup ? `(#${selectedSubIndex + 1} / ${subOrdersCount})` : ''}
        </h4>
        <div className="space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>
              <span className="text-slate-500 dark:text-slate-400">Mã đơn:</span>{' '}
              <span
                className="font-mono font-semibold text-blue-600 dark:text-blue-400"
                title={fullOrderCode}
              >
                #{shortOrderCode}
              </span>
            </p>
            <Badge variant={getOrderStatusBadgeVariant(order.status)}>
              {getOrderStatusLabel(order.status)}
            </Badge>
          </div>
          <p>
            <span className="text-slate-500 dark:text-slate-400">Ngày tạo:</span>{' '}
            <span className="font-medium text-slate-800 dark:text-slate-100">{formatDate(order.createdAt)}</span>
          </p>
          <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 space-y-1">
            <span className="text-slate-500 dark:text-slate-400 block">Gian hàng cung cấp (Vendor):</span>
            {orderVendors.length > 0 ? (
              <div className="space-y-1">
                {orderVendors.map((v) => (
                  <div key={v.id} className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-100">
                      <Store className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      {v.name}
                    </span>
                    <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      {v.vendorCode}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-slate-400 italic">Đơn trực thuộc hệ thống MIVA</span>
            )}
          </div>
          <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Thanh toán: </span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {getPaymentMethodLabel(order.payment?.method || order.paymentMethod)}
              </span>
            </div>
            <div>
              <PaymentStatusBadge status={order.payment?.status} />
              {order.payment?.paidAt && (
                <span className="block text-[10px] text-slate-400 text-right mt-0.5">
                  {formatDate(order.payment.paidAt)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
