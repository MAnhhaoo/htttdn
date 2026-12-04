import {
  Truck,
  CheckCircle2,
  AlertCircle,
  Store,
  Layers,
  ChevronDown,
  ChevronUp,
  Printer,
} from 'lucide-react';
import { printInvoicePdf } from '@shared/utils/printPdfUtil';
import { formatPrice } from '../../../utils/formatPrice';
import {
  computeBatchOrderFinancials,
  getOrderStoreName,
  formatShortOrderCode,
} from '../../../utils/orderHelpers';
import OrderItemRow from './OrderItemRow';
import SubOrderCard from './SubOrderCard';
import OrderCardFooter from './OrderCardFooter';
import { getStatusColor, getStatusText } from './orderDisplayHelpers';

export default function OrderCard({
  order,
  isExpanded,
  reviewedMap,
  reorderingKey,
  onToggleExpand,
  onOpenReview,
  onSelectCancelTarget,
  onShippingInfoToast,
  onReorder,
}) {
  const subOrders = order.subOrders || [order];
  const isMerged = order.isMergedGroup && subOrders.length > 1;
  const fin = computeBatchOrderFinancials(subOrders);

  const storeNames = Array.from(
    new Set(subOrders.map((so) => getOrderStoreName(so)).filter(Boolean)),
  );

  const groupStatus = order.groupStatus || order.status;
  const isAllPending = subOrders.every((so) => so.status === 'pending');
  const isAllCompleted = subOrders.every((so) => so.status === 'completed');
  const isAllCancelled = fin.isAllCancelled;
  const isAnyShipping = subOrders.some((so) => so.status === 'shipping');

  return (
    <div className="bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl overflow-hidden shadow-xs transition hover:shadow-md">
      {/* Order Header */}
      <div className="p-4 sm:p-5 border-b border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-4 bg-light-bg/70 dark:bg-dark-bg/60">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p
              className="text-xs font-mono font-bold text-light-muted dark:text-dark-muted"
              title={order.orderCode || order.id}
            >
              {isMerged ? 'MÃ HÓA ĐƠN GỘP' : 'MÃ ĐƠN'} #
              {formatShortOrderCode(order.orderCode || order.id)}
            </p>

            {storeNames.map((sName) => (
              <span
                key={sName}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
              >
                <Store className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                {sName}
              </span>
            ))}
          </div>

          <p className="font-semibold text-xs text-light-text dark:text-dark-text">
            lúc{' '}
            {new Date(order.createdAt).toLocaleDateString('vi-VN', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={() => printInvoicePdf(subOrders[0] || order)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-border dark:border-dark-border bg-white dark:bg-dark-card hover:border-primary hover:text-primary text-xs font-semibold transition cursor-pointer"
            title="In hoặc lưu hóa đơn dạng PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">In PDF</span>
          </button>

          <div className="text-right">
            {fin.isPartiallyCancelled ? (
              <>
                <p className="text-xs text-light-muted dark:text-dark-muted mb-0.5">
                  Thực thanh toán ({fin.activeCount}/{fin.totalSubCount} đơn)
                </p>
                <p className="font-bold text-base sm:text-lg text-primary">
                  {formatPrice(fin.activeTotalAmount)}
                </p>
                <p className="text-[11px] font-medium mt-0.5 flex items-center justify-end gap-1 flex-wrap">
                  <span className="line-through text-light-muted dark:text-dark-muted">
                    {formatPrice(fin.originalTotalAmount)}
                  </span>
                  <span className="text-rose-600 dark:text-rose-400 font-semibold">
                    &bull; Đã hủy {fin.cancelledCount} đơn (-{formatPrice(fin.cancelledAmount)})
                  </span>
                </p>
              </>
            ) : fin.isAllCancelled ? (
              <>
                <p className="text-xs text-light-muted dark:text-dark-muted mb-0.5">
                  {isMerged
                    ? `Thực thanh toán (Đã hủy ${fin.totalSubCount}/${fin.totalSubCount})`
                    : 'Thực thanh toán (Đã hủy)'}
                </p>
                <p className="font-bold text-base sm:text-lg text-light-muted dark:text-dark-muted">
                  0 ₫
                </p>
                <p className="text-[11px] font-medium mt-0.5 flex items-center justify-end gap-1 flex-wrap">
                  <span className="line-through text-light-muted dark:text-dark-muted">
                    {formatPrice(fin.originalTotalAmount)}
                  </span>
                  <span className="text-rose-600 dark:text-rose-400 font-semibold">
                    &bull; Đã hủy
                  </span>
                </p>
              </>
            ) : (
              <>
                <p className="text-xs text-light-muted dark:text-dark-muted mb-0.5">
                  {isMerged ? `Tổng thanh toán (${subOrders.length} đơn)` : 'Tổng thanh toán'}
                </p>
                <p className="font-bold text-base sm:text-lg text-primary">
                  {formatPrice(fin.activeTotalAmount)}
                </p>
              </>
            )}
          </div>

          <div>
            <span
              className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border ${getStatusColor(
                groupStatus,
              )}`}
            >
              {groupStatus === 'mixed' && fin.isPartiallyCancelled
                ? `${fin.activeCount}/${fin.totalSubCount} đơn hiệu lực`
                : getStatusText(groupStatus)}
            </span>
          </div>

          {isMerged && (
            <button
              type="button"
              onClick={() => onToggleExpand(order.id)}
              className="p-1.5 rounded-xl border border-light-border dark:border-dark-border bg-white dark:bg-dark-card hover:bg-light-bg dark:hover:bg-dark-bg text-light-muted dark:text-dark-muted transition cursor-pointer"
              title={isExpanded ? 'Thu gọn chi tiết' : 'Xem chi tiết các đơn con'}
            >
              {isExpanded ? (
                <ChevronUp className="w-4 h-4 text-primary" />
              ) : (
                <ChevronDown className="w-4 h-4 text-primary" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Dải Banner Hóa đơn gộp */}
      {isMerged && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-primary/10 dark:bg-primary/15 border-b border-primary/20 text-xs">
          <div className="font-bold text-[#1A3A2C] dark:text-primary flex items-center gap-2">
            <Layers className="w-4 h-4 text-primary" />
            Hóa đơn gộp gồm {subOrders.length} đơn hàng đặt cùng lượt (
            {new Date(order.createdAt).toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            {new Date(order.createdAt).toLocaleDateString('vi-VN')})
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-light-text dark:text-dark-text font-medium">
            {fin.isPartiallyCancelled ? (
              <>
                <span>
                  SL còn giao: <strong>{fin.activeQty} SP</strong>{' '}
                  <span className="text-light-muted dark:text-dark-muted">
                    (/{fin.originalQty} SP)
                  </span>
                </span>
                <span>
                  Tạm tính còn lại: <strong>{formatPrice(fin.activeSubtotalAmount)}</strong>
                </span>
                {fin.activeDiscountAmount > 0 && (
                  <span className="text-emerald-700 dark:text-emerald-400">
                    KM áp dụng: <strong>-{formatPrice(fin.activeDiscountAmount)}</strong>
                  </span>
                )}
                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                  Đã hủy {fin.cancelledCount} đơn: -{formatPrice(fin.cancelledAmount)}
                </span>
                <span>
                  Thực thanh toán ({fin.activeCount}/{fin.totalSubCount} đơn):{' '}
                  <strong className="text-primary text-sm font-bold">
                    {formatPrice(fin.activeTotalAmount)}
                  </strong>
                  <span className="line-through text-light-muted dark:text-dark-muted ml-1.5">
                    {formatPrice(fin.originalTotalAmount)}
                  </span>
                </span>
              </>
            ) : fin.isAllCancelled ? (
              <>
                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                  Đã hủy toàn bộ {fin.totalSubCount}/{fin.totalSubCount} đơn (-
                  {formatPrice(fin.cancelledAmount)})
                </span>
                <span>
                  Thực thanh toán:{' '}
                  <strong className="text-light-muted dark:text-dark-muted text-sm font-bold">
                    0 ₫
                  </strong>
                  <span className="line-through text-light-muted dark:text-dark-muted ml-1.5">
                    {formatPrice(fin.originalTotalAmount)}
                  </span>
                </span>
              </>
            ) : (
              <>
                <span>
                  Tổng SL: <strong>{fin.activeQty} SP</strong>
                </span>
                <span>
                  Tổng tạm tính: <strong>{formatPrice(fin.activeSubtotalAmount)}</strong>
                </span>
                {fin.activeDiscountAmount > 0 && (
                  <span className="text-emerald-700 dark:text-emerald-400">
                    Tổng KM: <strong>-{formatPrice(fin.activeDiscountAmount)}</strong>
                  </span>
                )}
                <span>
                  Tổng thanh toán ({subOrders.length} đơn):{' '}
                  <strong className="text-primary text-sm font-bold">
                    {formatPrice(fin.activeTotalAmount)}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Status Note Banners */}
      {isAnyShipping && (
        <div className="px-5 py-2.5 bg-purple-50 dark:bg-purple-950/30 border-b border-purple-100 dark:border-purple-900/40 text-xs text-purple-800 dark:text-purple-300 flex items-center gap-2">
          <Truck className="w-4 h-4 shrink-0 text-purple-600" />
          <span>
            <strong>Đơn hàng đang trên đường giao:</strong> Quý khách vui lòng kiểm tra điện thoại khi nhân viên giao hàng liên hệ.
          </span>
        </div>
      )}

      {isAllCompleted && (
        <div className="px-5 py-2.5 bg-emerald-50 dark:bg-emerald-950/30 border-b border-emerald-100 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>
              <strong>Giao hàng thành công!</strong> Hãy dành ít phút đánh giá chất lượng sản phẩm để nhận điểm tích lũy.
            </span>
          </div>
        </div>
      )}

      {isAllCancelled && (
        <div className="px-5 py-2.5 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-100 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>
              <strong>Đơn hàng đã được hủy:</strong>{' '}
              {order.payment?.status === 'refunded'
                ? 'Tiền thanh toán trước đã được hoàn trả về ví/tài khoản của bạn.'
                : 'Yêu cầu thanh toán đã được hủy, không phát sinh chi phí.'}
            </span>
          </div>
        </div>
      )}

      {/* Chi tiết đơn hàng */}
      {isMerged ? (
        isExpanded && (
          <div className="p-4 sm:p-6 bg-light-bg/50 dark:bg-dark-bg/40 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {subOrders.map((subOrder, subIdx) => (
                <SubOrderCard
                  key={subOrder.id}
                  subOrder={subOrder}
                  subIdx={subIdx}
                  reviewedMap={reviewedMap}
                  reorderingKey={reorderingKey}
                  onOpenReview={onOpenReview}
                  onSelectCancelTarget={onSelectCancelTarget}
                  onShippingInfoToast={onShippingInfoToast}
                  onReorder={onReorder}
                />
              ))}
            </div>
          </div>
        )
      ) : (
        <div className="p-4 sm:p-6">
          <ul className="divide-y divide-light-border dark:divide-dark-border">
            {order.details?.map((item) => (
              <OrderItemRow
                key={item.id}
                item={item}
                orderId={order.id}
                orderStatus={order.status}
                reviewedData={reviewedMap[item.id]}
                onOpenReview={onOpenReview}
              />
            ))}
          </ul>
        </div>
      )}

      {/* Order Footer Actions */}
      <OrderCardFooter
        order={order}
        subOrders={subOrders}
        isMerged={isMerged}
        isAllPending={isAllPending}
        isAllCompleted={isAllCompleted}
        reorderingKey={reorderingKey}
        onSelectCancelTarget={onSelectCancelTarget}
        onShippingInfoToast={onShippingInfoToast}
        onReorder={onReorder}
      />
    </div>
  );
}
