import { Package, Store, TicketPercent } from 'lucide-react';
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
  const hasDiscount = appliedVouchers.length > 0 || Number(order.discountAmount) > 0;
  const totalAllQty = allProductRows.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

  return (
    <div className="space-y-3">
      {/* 1. DANH SÁCH SẢN PHẨM THEO HÀNG NGANG (NHẤN ĐỂ XEM CHI TIẾT BÊN DƯỚI) */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h4 className="text-xs uppercase tracking-wider font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            {isMergedGroup
              ? `Sản phẩm trong hóa đơn (${subOrdersCount} đơn • ${allProductRows.length} SP)`
              : `Sản phẩm trong đơn (${allProductRows.length} mặt hàng • SL: ${totalAllQty})`}
          </h4>
          {isMergedGroup && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Tổng:{' '}
              <strong className="text-blue-600 dark:text-blue-400">
                {formatCurrency(batchFin.activeTotalAmount)}
              </strong>
            </span>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
          {allProductRows.map((item) => {
            const isSelected = selectedProductRow?.rowKey === item.rowKey;
            const isCancelled = item.subOrderStatus === 'cancelled';

            return (
              <button
                key={item.rowKey}
                type="button"
                onClick={() => onSelectProductRow(item)}
                className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors cursor-pointer border-l-[3px] ${
                  isSelected
                    ? 'bg-[#EEF5F1]/80 dark:bg-[#1A3A2C]/35 border-l-[#1A3A2C] dark:border-l-[#C9A84C]'
                    : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                } ${isCancelled && !isSelected ? 'opacity-65' : ''}`}
              >
                {item.image ? (
                  <img
                    src={item.image}
                    alt={item.productName}
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0" />
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isMergedGroup && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          isSelected
                            ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        #{item.subIndex + 1}
                      </span>
                    )}
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {item.productName || 'Sản phẩm'}
                    </p>
                    {isMergedGroup && (
                      <Badge
                        variant={getOrderStatusBadgeVariant(item.subOrderStatus)}
                        className="text-[10px] py-0 px-1.5 shrink-0"
                      >
                        {item.subOrderStatus.toUpperCase()}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    <span>
                      {item.colorName}
                      {item.size ? ` • Size ${item.size}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                      <Store className="w-3 h-3 shrink-0" />
                      {item.vendorName}
                    </span>
                    {isMergedGroup && (
                      <span className="font-mono text-blue-600 dark:text-blue-400">
                        #{item.subOrderShortCode}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`text-xs font-bold ${
                      isCancelled
                        ? 'line-through text-slate-400'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {formatCurrency(item.price * item.quantity)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {formatCurrency(item.price)} × {item.quantity}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. THÔNG TIN CHI TIẾT SẢN PHẨM ĐANG CHỌN */}
      {selectedProductRow && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3.5 py-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Chi tiết sản phẩm đang chọn
              {isMergedGroup ? ` • Đơn #${selectedSubIndex + 1} (#${selectedProductRow.subOrderShortCode})` : ''}
            </div>
            <Badge
              variant={getOrderStatusBadgeVariant(selectedProductRow.subOrderStatus)}
              className="text-[10px] py-0 px-1.5"
            >
              {selectedProductRow.subOrderStatus.toUpperCase()}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
            <div className="min-w-0">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {selectedProductRow.productName}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {selectedProductRow.colorName ? ` • ${selectedProductRow.colorName}` : ''}
                {selectedProductRow.size ? ` • Size ${selectedProductRow.size}` : ''}
                {selectedProductRow.vendorName ? ` • ${selectedProductRow.vendorName}` : ''}
              </span>
            </div>
            <div className="shrink-0 text-slate-600 dark:text-slate-300">
              {formatCurrency(selectedProductRow.price)} × {selectedProductRow.quantity} ={' '}
              <strong className="text-slate-900 dark:text-white">
                {formatCurrency(selectedProductRow.price * selectedProductRow.quantity)}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* 3. KHUYẾN MÃI (CHỈ HIỂN THỊ KHI CÓ ÁP DỤNG) */}
      {hasDiscount && (
        <div className="bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl px-3 py-2.5 border border-emerald-200/70 dark:border-emerald-900/50 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
            <TicketPercent className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            Khuyến mãi áp dụng
          </div>
          {appliedVouchers.length > 0 ? (
            <div className="space-y-1">
              {appliedVouchers.map((vd, idx) => (
                <div
                  key={vd.id || idx}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                      {vd.voucher?.code || 'VOUCHER'}
                    </span>
                    <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                      {vd.voucher?.scope === 'vendor' ? 'Shop' : 'Sàn'}
                    </Badge>
                  </div>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                    -{formatCurrency(vd.discountAmount || 0)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300">
              <span>Giảm giá khuyến mãi trực tiếp</span>
              <strong>-{formatCurrency(order.discountAmount)}</strong>
            </div>
          )}
        </div>
      )}

      {/* 4. TỔNG THANH TOÁN GỌN */}
      <div className="w-full bg-slate-50 dark:bg-slate-900/50 rounded-xl px-3.5 py-2.5 border border-slate-200 dark:border-slate-800 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Tạm tính ({totalQuantity} SP):{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {formatCurrency(order.subtotalAmount ?? order.totalAmount)}
            </strong>
          </span>
          {Number(order.discountAmount) > 0 && (
            <span className="text-emerald-600 dark:text-emerald-400">
              Giảm giá: <strong>-{formatCurrency(order.discountAmount)}</strong>
            </span>
          )}
          <span>
            Vận chuyển:{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {Number(order.shippingFee) > 0 ? formatCurrency(order.shippingFee) : 'Miễn phí'}
            </strong>
          </span>
        </div>

        <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/80 dark:border-slate-800">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
            {order.status === 'cancelled'
              ? `${isMergedGroup ? `Đơn #${selectedSubIndex + 1} ` : 'Đơn '}đã hủy`
              : isMergedGroup
                ? `Thành tiền đơn #${selectedSubIndex + 1}`
                : 'Tổng thanh toán'}
          </span>
          {order.status === 'cancelled' ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="line-through text-slate-400 text-xs">
                {formatCurrency(order.totalAmount)}
              </span>
              <span className="font-bold text-rose-600 dark:text-rose-400 text-sm">0 ₫</span>
            </span>
          ) : (
            <span className="font-bold text-blue-600 dark:text-blue-400 text-base">
              {formatCurrency(order.totalAmount)}
            </span>
          )}
        </div>

        {isMergedGroup && (
          <div className="flex items-center justify-between pt-1 border-t border-indigo-200/70 dark:border-indigo-800/70 text-xs">
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
              {batchFin.isPartiallyCancelled
                ? `Thực thu còn lại (${batchFin.activeCount}/${batchFin.totalSubCount} đơn)`
                : batchFin.isAllCancelled
                  ? `Thực thu (Đã hủy ${batchFin.totalSubCount}/${batchFin.totalSubCount} đơn)`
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
