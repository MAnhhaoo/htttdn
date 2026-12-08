import { Store } from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatCurrency } from '../../../utils/formatHelpers';
import { getOrderStatusBadgeVariant } from '../../../utils/orderHelpers';

export default function OrderItemsAndTotals({
  order,
  allProductRows,
  selectedProductRow,
  onSelectProductRow,
  totalQuantity,
  appliedVouchers,
  isMergedGroup,
  selectedSubIndex,
  subOrdersCount,
  batchFin,
}) {
  const totalAllQty = allProductRows.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const subtotal = Number(order.subtotalAmount ?? order.totalAmount ?? 0);
  const productPromoDiscount = Number(order.productPromoDiscount || 0);
  const invoiceTierDiscount = Number(order.invoiceTierDiscount || 0);
  const voucherDiscount = Number(order.voucherDiscount || 0);
  const totalDiscount = Number(order.discountAmount || 0);
  const shippingFee = Number(order.shippingFee || 0);

  return (
    <div className="space-y-4">
      {/* 1. DANH SÁCH SẢN PHẨM GỌN 3 CỘT (SẢN PHẨM | SL | THÀNH TIỀN) */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
            {isMergedGroup
              ? `Sản phẩm (${subOrdersCount} đơn • ${allProductRows.length} SP, ${totalAllQty} cái)`
              : `Sản phẩm (${allProductRows.length} mặt hàng, ${totalAllQty} cái)`}
          </h4>
          {isMergedGroup && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Bấm dòng để đổi đơn con
            </span>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="grid grid-cols-[1fr_44px_96px] gap-2 px-3 py-2 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <span>Sản phẩm</span>
            <span className="text-center">SL</span>
            <span className="text-right">Thành tiền</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {allProductRows.map((item) => {
              const isSelected = isMergedGroup && selectedProductRow?.rowKey === item.rowKey;
              const isCancelled = item.subOrderStatus === 'cancelled';

              return (
                <button
                  key={item.rowKey}
                  type="button"
                  onClick={() => onSelectProductRow(item)}
                  className={`w-full text-left grid grid-cols-[1fr_44px_96px] items-center gap-2 px-3 py-2.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EEF5F1]/80 dark:bg-[#1A3A2C]/35'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                  } ${isCancelled && !isSelected ? 'opacity-60' : ''}`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isMergedGroup && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            isSelected
                              ? 'bg-[#1A3A2C] text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          #{item.subIndex + 1}
                        </span>
                      )}
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {item.productName || 'Sản phẩm'}
                      </p>
                      {isMergedGroup && isCancelled && (
                        <Badge
                          variant={getOrderStatusBadgeVariant(item.subOrderStatus)}
                          className="text-[9px] py-0 px-1 shrink-0"
                        >
                          Hủy
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-400 mt-0.5">
                      <span>{formatCurrency(item.price)}</span>
                      {(item.colorName || item.size) && (
                        <span className="truncate">
                          • {[item.colorName, item.size ? `Size ${item.size}` : ''].filter(Boolean).join(' / ')}
                        </span>
                      )}
                      {item.vendorName && (
                        <span className="inline-flex items-center gap-0.5 text-slate-500 dark:text-slate-400 truncate">
                          • <Store className="w-2.5 h-2.5 shrink-0" /> {item.vendorName}
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 text-center">
                    x{item.quantity}
                  </span>

                  <span
                    className={`text-xs font-bold text-right whitespace-nowrap ${
                      isCancelled
                        ? 'line-through text-slate-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. TỔNG HỢP THANH TOÁN GỌN GÀNG KIỂU BIÊN LAI */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3.5 py-3 space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
          <span>Tạm tính ({totalQuantity} sản phẩm)</span>
          <span className="font-medium text-slate-700 dark:text-slate-200">
            {formatCurrency(subtotal)}
          </span>
        </div>

        {productPromoDiscount > 0 && (
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Chiết khấu khuyến mãi SP</span>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              -{formatCurrency(productPromoDiscount)}
            </span>
          </div>
        )}

        {invoiceTierDiscount > 0 && (
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Giảm theo mức hóa đơn</span>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              -{formatCurrency(invoiceTierDiscount)}
            </span>
          </div>
        )}

        {voucherDiscount > 0 ? (
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>
              Giảm voucher
              {appliedVouchers.length > 0
                ? ` (${appliedVouchers.map((v) => v.voucher?.code).filter(Boolean).join(', ')})`
                : ''}
            </span>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              -{formatCurrency(voucherDiscount)}
            </span>
          </div>
        ) : (
          totalDiscount > 0 &&
          productPromoDiscount === 0 &&
          invoiceTierDiscount === 0 && (
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>Giảm giá / Voucher</span>
              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                -{formatCurrency(totalDiscount)}
              </span>
            </div>
          )
        )}

        {shippingFee > 0 && (
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Phí vận chuyển</span>
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {formatCurrency(shippingFee)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 mt-1 border-t border-slate-200 dark:border-slate-800">
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            {order.status === 'cancelled'
              ? `${isMergedGroup ? `Đơn #${selectedSubIndex + 1} ` : 'Đơn '}đã hủy`
              : isMergedGroup
                ? `Thanh toán đơn #${selectedSubIndex + 1}`
                : 'Tổng thanh toán'}
          </span>
          {order.status === 'cancelled' ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="line-through text-slate-400 text-xs">
                {formatCurrency(order.totalAmount)}
              </span>
              <span className="font-extrabold text-rose-600 dark:text-rose-400 text-base">0 ₫</span>
            </span>
          ) : (
            <span className="font-extrabold text-[#1A3A2C] dark:text-[#DEC47E] text-base">
              {formatCurrency(order.totalAmount)}
            </span>
          )}
        </div>

        {isMergedGroup && (
          <div className="flex items-center justify-between pt-1.5 border-t border-dashed border-slate-200 dark:border-slate-700 text-xs">
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
              {batchFin.isPartiallyCancelled
                ? `Tổng thực thu (${batchFin.activeCount}/${batchFin.totalSubCount} đơn)`
                : batchFin.isAllCancelled
                  ? `Thực thu (Hủy ${batchFin.totalSubCount}/${batchFin.totalSubCount} đơn)`
                  : `Tổng cả ${subOrdersCount} đơn gộp`}
            </span>
            <span className="font-extrabold text-indigo-600 dark:text-indigo-400 text-sm">
              {formatCurrency(batchFin.activeTotalAmount)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
