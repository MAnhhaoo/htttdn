import { CreditCard, RotateCcw, Loader2 } from 'lucide-react';
import { formatShortOrderCode } from '../../../utils/orderHelpers';
import { getCancelRefundState, getPaymentMethodText } from './orderDisplayHelpers';

export default function OrderCardFooter({
  order,
  subOrders,
  isMerged,
  isAllPending,
  isAllCompleted,
  reorderingKey,
  onSelectCancelTarget,
  onShippingInfoToast,
  onReorder,
}) {
  const singleReqState = !isMerged ? getCancelRefundState(order) : null;
  const isSingleCancellable = !isMerged && ['pending', 'confirmed', 'processing'].includes(order.status);
  const isSingleShipping = !isMerged && order.status === 'shipping';
  const isSingleCompleted = !isMerged && order.status === 'completed';
  const isSinglePaid = !isMerged && order.payment?.status === 'paid';
  const isSingleRefunded = !isMerged && order.payment?.status === 'refunded';

  return (
    <div className="p-4 sm:px-6 py-3 border-t border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3 text-xs bg-light-bg/40 dark:bg-dark-bg/20">
      <div className="text-light-muted dark:text-dark-muted flex items-center gap-2">
        <CreditCard className="w-4 h-4 text-light-muted" />
        <span>
          Phương thức thanh toán:{' '}
          <strong className="font-semibold text-light-text dark:text-dark-text">
            {getPaymentMethodText(order.payment?.method)}
          </strong>
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {isMerged &&
          isAllPending &&
          !subOrders.some((so) => getCancelRefundState(so)?.status === 'pending') && (
            <button
              type="button"
              onClick={() =>
                onSelectCancelTarget({
                  type: 'batch',
                  mode: 'cancel',
                  isPrepaid: subOrders.some((so) => so.payment?.status === 'paid'),
                  subOrders,
                  code: formatShortOrderCode(order.orderCode || order.id),
                })
              }
              className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:text-rose-300 dark:border-rose-800 text-xs font-semibold transition cursor-pointer"
            >
              Hủy toàn bộ {subOrders.length} đơn hàng
            </button>
          )}

        {!isMerged && (
          <>
            {singleReqState?.status === 'pending' ? (
              <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold">
                {singleReqState.type === 'cancel_refund'
                  ? 'Đang chờ điều phối duyệt hủy & hoàn tiền'
                  : 'Đang chờ điều phối duyệt hoàn tiền'}
              </span>
            ) : isSingleCancellable ? (
              <button
                type="button"
                onClick={() =>
                  onSelectCancelTarget({
                    type: 'single',
                    mode: 'cancel',
                    isPrepaid: isSinglePaid,
                    id: order.id,
                    code: formatShortOrderCode(order.orderCode || order.id),
                  })
                }
                className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:text-rose-300 dark:border-rose-800 text-xs font-semibold transition cursor-pointer"
              >
                {isSinglePaid ? 'Yêu cầu hủy & hoàn tiền' : 'Hủy đơn hàng'}
              </button>
            ) : isSingleShipping ? (
              <div className="flex flex-col items-end gap-1">
                <button
                  type="button"
                  onClick={onShippingInfoToast}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-not-allowed"
                >
                  Không thể hủy đơn
                </button>
                <span className="text-[11px] text-amber-600 dark:text-amber-400">
                  Đơn hàng đang vận chuyển, vui lòng thao tác lại sau khi nhận hàng.
                </span>
              </div>
            ) : isSingleCompleted && isSingleRefunded ? (
              <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold">
                Đã hoàn tiền
              </span>
            ) : isSingleCompleted && isSinglePaid ? (
              <button
                type="button"
                onClick={() =>
                  onSelectCancelTarget({
                    type: 'single',
                    mode: 'refund',
                    isPrepaid: true,
                    id: order.id,
                    code: formatShortOrderCode(order.orderCode || order.id),
                  })
                }
                className="px-3.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800 text-xs font-semibold transition cursor-pointer"
              >
                Yêu cầu hoàn tiền
              </button>
            ) : null}

            {singleReqState?.status === 'rejected' && (
              <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                Từ chối hoàn tiền: {singleReqState.note}
              </span>
            )}
          </>
        )}

        {isMerged && isAllCompleted && (
          <button
            type="button"
            disabled={Boolean(reorderingKey)}
            onClick={() =>
              onReorder(
                subOrders.map((so) => so.id),
                `batch-${order.id}`,
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold transition cursor-pointer shadow-xs disabled:opacity-50"
          >
            {reorderingKey === `batch-${order.id}` ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            Mua lại toàn bộ {subOrders.length} đơn
          </button>
        )}

        {!isMerged && order.status === 'completed' && (
          <button
            type="button"
            disabled={Boolean(reorderingKey)}
            onClick={() => onReorder([order.id], `single-${order.id}`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold transition cursor-pointer shadow-xs disabled:opacity-50"
          >
            {reorderingKey === `single-${order.id}` ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            Mua lại
          </button>
        )}
      </div>
    </div>
  );
}
