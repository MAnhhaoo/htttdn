import { Store, RotateCcw, Loader2 } from 'lucide-react';
import { formatPrice } from '../../../utils/formatPrice';
import { getOrderStoreName, formatShortOrderCode } from '../../../utils/orderHelpers';
import OrderItemRow from './OrderItemRow';
import {
  getStatusColor,
  getStatusText,
  getCancelRefundState,
} from './orderDisplayHelpers';

export default function SubOrderCard({
  subOrder,
  subIdx,
  reviewedMap,
  reorderingKey,
  onOpenReview,
  onSelectCancelTarget,
  onShippingInfoToast,
  onReorder,
}) {
  const subStoreName = getOrderStoreName(subOrder);
  const subDetails = subOrder.details || [];
  const subQty = subDetails.reduce((sum, d) => sum + Number(d.quantity || 0), 0);
  const subSubtotal = Number(subOrder.subtotalAmount ?? subOrder.totalAmount ?? 0);
  const subDiscount = Number(subOrder.discountAmount || 0);
  const subFullCode = subOrder.orderCode || subOrder.id;
  const subCode = `#${formatShortOrderCode(subFullCode)}`;
  const isSubCancelled = subOrder.status === 'cancelled';

  const reqState = getCancelRefundState(subOrder);
  const isCancellable = ['pending', 'confirmed', 'processing'].includes(subOrder.status);
  const isShipping = subOrder.status === 'shipping';
  const isCompleted = subOrder.status === 'completed';
  const isPaid = subOrder.payment?.status === 'paid';
  const isRefunded = subOrder.payment?.status === 'refunded';
  const showActions = Boolean(reqState || isCancellable || isShipping || isCompleted);

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 shadow-xs flex flex-col justify-between transition ${
        isSubCancelled
          ? 'border-rose-200/80 dark:border-rose-900/50 bg-rose-50/20 dark:bg-rose-950/10 opacity-85'
          : 'border-light-border dark:border-dark-border bg-white dark:bg-dark-card'
      }`}
    >
      {/* Header của Đơn hàng con */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-border dark:border-dark-border pb-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-2 py-0.5 rounded-md text-white text-[11px] font-bold ${
              isSubCancelled ? 'bg-gray-400 dark:bg-gray-600' : 'bg-[#1A3A2C]'
            }`}
          >
            Đơn hàng #{subIdx + 1}
          </span>
          <span
            className={`text-xs font-mono font-bold ${
              isSubCancelled
                ? 'text-light-muted dark:text-dark-muted line-through'
                : 'text-primary'
            }`}
            title={subFullCode}
          >
            {subCode}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getStatusColor(
              subOrder.status,
            )}`}
          >
            {getStatusText(subOrder.status)}
          </span>
        </div>

        {subStoreName && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
            <Store className="w-3 h-3 text-amber-600 dark:text-amber-400" />
            {subStoreName}
          </span>
        )}
      </div>

      {/* Danh sách sản phẩm của Đơn hàng con */}
      <ul className="divide-y divide-light-border dark:divide-dark-border flex-1">
        {subDetails.map((item) => (
          <OrderItemRow
            key={item.id}
            item={item}
            orderId={subOrder.id}
            orderStatus={subOrder.status}
            reviewedData={reviewedMap[item.id]}
            onOpenReview={onOpenReview}
            compact
          />
        ))}
      </ul>

      {/* Footer & Tạm tính của Đơn con */}
      <div className="pt-2.5 border-t border-light-border dark:border-dark-border space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-light-muted dark:text-dark-muted">
          <span>Tạm tính đơn #{subIdx + 1}:</span>
          <span>
            <strong>{subQty} SP</strong> &bull;{' '}
            <span className={isSubCancelled ? 'line-through' : ''}>{formatPrice(subSubtotal)}</span>
          </span>
        </div>

        {subDiscount > 0 && (
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-medium">
            <span>Khuyến mãi voucher:</span>
            <span className={isSubCancelled ? 'line-through opacity-70' : ''}>
              -{formatPrice(subDiscount)}
            </span>
          </div>
        )}

        {isSubCancelled ? (
          <div className="flex items-center justify-between font-bold pt-1 border-t border-dashed border-rose-200 dark:border-rose-800/60">
            <span className="text-rose-600 dark:text-rose-400">Đã hủy (Không thanh toán):</span>
            <span className="text-sm flex items-center gap-1.5">
              <span className="line-through text-light-muted dark:text-dark-muted font-semibold text-xs">
                {formatPrice(subOrder.totalAmount)}
              </span>
              <span className="text-rose-600 dark:text-rose-400 text-xs font-bold">(0 ₫)</span>
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between font-bold pt-1 border-t border-dashed border-light-border dark:border-dark-border">
            <span className="text-light-text dark:text-dark-text">
              Thành tiền đơn #{subIdx + 1}:
            </span>
            <span className="text-primary text-sm">{formatPrice(subOrder.totalAmount)}</span>
          </div>
        )}

        {showActions && (
          <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
            {reqState?.status === 'pending' ? (
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold">
                {reqState.type === 'cancel_refund'
                  ? 'Đang chờ điều phối duyệt hủy & hoàn tiền'
                  : 'Đang chờ điều phối duyệt hoàn tiền'}
              </span>
            ) : isCancellable ? (
              <button
                type="button"
                onClick={() =>
                  onSelectCancelTarget({
                    type: 'single',
                    mode: 'cancel',
                    isPrepaid: isPaid,
                    id: subOrder.id,
                    code: formatShortOrderCode(subOrder.orderCode || subOrder.id),
                  })
                }
                className="px-3 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:text-rose-300 dark:border-rose-800 text-[11px] font-semibold transition cursor-pointer"
              >
                {isPaid
                  ? `Yêu cầu hủy & hoàn tiền #${subIdx + 1}`
                  : `Hủy đơn hàng #${subIdx + 1}`}
              </button>
            ) : isShipping ? (
              <button
                type="button"
                onClick={onShippingInfoToast}
                className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 text-[11px] font-medium cursor-not-allowed"
                title="Đơn hàng đang vận chuyển, vui lòng thao tác lại sau khi nhận hàng"
              >
                Không thể hủy (Đang vận chuyển)
              </button>
            ) : isCompleted && isRefunded ? (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold">
                Đã hoàn tiền
              </span>
            ) : isCompleted && isPaid ? (
              <button
                type="button"
                onClick={() =>
                  onSelectCancelTarget({
                    type: 'single',
                    mode: 'refund',
                    isPrepaid: true,
                    id: subOrder.id,
                    code: formatShortOrderCode(subOrder.orderCode || subOrder.id),
                  })
                }
                className="px-3 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800 text-[11px] font-semibold transition cursor-pointer"
              >
                Yêu cầu hoàn tiền #{subIdx + 1}
              </button>
            ) : null}

            {isCompleted && (
              <button
                type="button"
                disabled={Boolean(reorderingKey)}
                onClick={() => onReorder([subOrder.id], `sub-${subOrder.id}`)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-primary hover:bg-primary-dark text-white text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
              >
                {reorderingKey === `sub-${subOrder.id}` ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RotateCcw className="w-3 h-3" />
                )}
                Mua lại đơn #{subIdx + 1}
              </button>
            )}

            {reqState?.status === 'rejected' && (
              <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium w-full text-right">
                Từ chối hoàn tiền: {reqState.note}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
