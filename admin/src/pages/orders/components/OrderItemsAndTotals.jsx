import { Package, Store, TicketPercent } from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatCurrency } from '../../../utils/formatHelpers';

export default function OrderItemsAndTotals({
  order,
  orderItems,
  totalQuantity,
  appliedVouchers,
  isMergedGroup,
  selectedSubIndex,
  subOrdersCount,
  batchFin,
}) {
  return (
    <>
      {/* 1. DANH SÁCH SẢN PHẨM TRONG ĐƠN */}
      <div>
        <h4 className="text-xs uppercase tracking-wider font-bold text-slate-800 dark:text-slate-100 mb-2.5 flex items-center gap-2">
          <Package className="w-4 h-4 text-blue-600 shrink-0" />
          Sản phẩm trong đơn {isMergedGroup ? `#${selectedSubIndex + 1}` : ''} ({orderItems.length} mặt hàng • SL: {totalQuantity})
        </h4>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {orderItems.map((item, index) => (
              <div key={index} className="p-3 flex items-start gap-2.5">
                {item.image ? (
                  <img src={item.image} alt={item.productName} className="w-10 h-10 rounded object-cover border border-slate-200 dark:border-slate-800 shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded bg-slate-100 border border-slate-200 dark:border-slate-800 shrink-0" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug">
                    <span className="font-mono text-slate-400 mr-1.5">#{index + 1}</span>
                    {item.productName || 'Sản phẩm'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {item.colorName} • Size {item.size}
                    {item.productVariant?.sku ? ` • SKU: ${item.productVariant.sku}` : ''}
                  </p>
                  <p className="text-[11px] text-indigo-600 dark:text-indigo-400 flex flex-wrap items-center gap-1">
                    <Store className="w-3 h-3 shrink-0" />
                    <span>{item.vendorName}</span>
                    {item.vendorCode && (
                      <span className="font-mono font-semibold bg-indigo-50 dark:bg-indigo-950/60 px-1 rounded border border-indigo-200 dark:border-indigo-800">
                        {item.vendorCode}
                      </span>
                    )}
                  </p>
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatCurrency(item.price)} <strong className="text-slate-700 dark:text-slate-200">x{item.quantity}</strong>
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {formatCurrency(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="px-3 py-2 bg-slate-50/80 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-600 dark:text-slate-300">
              Tạm tính (<span className="text-blue-600 dark:text-blue-400 font-bold">{totalQuantity} SP</span>):
            </span>
            <span className="text-slate-800 dark:text-slate-100 font-bold">
              {formatCurrency(order.subtotalAmount ?? order.totalAmount)}
            </span>
          </div>
        </div>
      </div>

      {/* Khuyến mãi áp dụng (VoucherDetail) & Tổng thanh toán */}
      <div className="grid grid-cols-1 gap-2.5">
        {/* Voucher Detail Box */}
        <div className="bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl p-3 border border-emerald-200/70 dark:border-emerald-900/50 space-y-2">
          <h5 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
            <TicketPercent className="w-4 h-4 text-emerald-600 shrink-0" />
            Khuyến mãi áp dụng
          </h5>
          {appliedVouchers.length > 0 ? (
            <div className="space-y-1.5">
              {appliedVouchers.map((vd, idx) => (
                <div
                  key={vd.id || idx}
                  className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-[10px]">
                        #{vd.sequence || idx + 1}
                      </span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                        {vd.voucher?.code || 'VOUCHER'}
                      </span>
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                        {vd.voucher?.scope === 'vendor' ? 'Shop' : 'Sàn'}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {vd.voucher?.description || 'Khuyến mãi đơn hàng'} • Đủ ĐK: {formatCurrency(vd.eligibleAmount || 0)}
                    </p>
                  </div>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                    -{formatCurrency(vd.discountAmount || 0)}
                  </span>
                </div>
              ))}
            </div>
          ) : Number(order.discountAmount) > 0 ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              Giảm giá khuyến mãi trực tiếp: <strong>-{formatCurrency(order.discountAmount)}</strong>
            </p>
          ) : (
            <p className="text-xs text-slate-500 italic">
              Không áp dụng mã khuyến mãi (Voucher).
            </p>
          )}
        </div>

        {/* Summary Totals */}
        <div className="w-full bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3 border border-slate-200 dark:border-slate-800 space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">Tổng số lượng</span>
            <span className="font-semibold text-slate-800 dark:text-slate-100">{totalQuantity} sản phẩm</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">Tạm tính (Subtotal)</span>
            <span className="font-medium text-slate-800 dark:text-slate-100">{formatCurrency(order.subtotalAmount ?? order.totalAmount)}</span>
          </div>
          <div className="flex justify-between text-xs text-emerald-600 dark:text-emerald-400">
            <span>Giảm giá khuyến mãi</span>
            <span className="font-semibold">-{formatCurrency(order.discountAmount || 0)}</span>
          </div>
          <div className="flex justify-between text-xs pb-1.5 border-b border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Phí vận chuyển</span>
            <span className="font-medium text-slate-800 dark:text-slate-100">
              {Number(order.shippingFee) > 0 ? formatCurrency(order.shippingFee) : 'Miễn phí'}
            </span>
          </div>
          <div className="flex justify-between items-center pt-1">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {order.status === 'cancelled'
                ? `${isMergedGroup ? `Đơn #${selectedSubIndex + 1} ` : 'Đơn '}đã hủy (Không thu)`
                : isMergedGroup
                  ? `Thành tiền đơn #${selectedSubIndex + 1}`
                  : 'Tổng thanh toán'}
            </span>
            {order.status === 'cancelled' ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="line-through text-slate-400 text-xs">
                  {formatCurrency(order.totalAmount)}
                </span>
                <span className="font-bold text-rose-600 dark:text-rose-400 text-base">0 ₫</span>
              </span>
            ) : (
              <span className="font-bold text-blue-600 dark:text-blue-400 text-base">{formatCurrency(order.totalAmount)}</span>
            )}
          </div>
          {isMergedGroup && (
            <div className="pt-2 border-t border-indigo-200 dark:border-indigo-800 space-y-1">
              {batchFin.isPartiallyCancelled ? (
                <>
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Tổng đặt ban đầu ({batchFin.totalSubCount} đơn)</span>
                    <span className="line-through">{formatCurrency(batchFin.originalTotalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-rose-600 dark:text-rose-400 font-medium">
                    <span>Trừ đơn đã hủy ({batchFin.cancelledCount} đơn)</span>
                    <span>-{formatCurrency(batchFin.cancelledAmount)}</span>
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      Thực thu còn lại ({batchFin.activeCount}/{batchFin.totalSubCount} đơn)
                    </span>
                    <span className="font-extrabold text-indigo-600 dark:text-indigo-400 text-base">
                      {formatCurrency(batchFin.activeTotalAmount)}
                    </span>
                  </div>
                </>
              ) : batchFin.isAllCancelled ? (
                <>
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Tổng đặt ban đầu ({batchFin.totalSubCount} đơn)</span>
                    <span className="line-through">{formatCurrency(batchFin.originalTotalAmount)}</span>
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                      Thực thu (Đã hủy {batchFin.totalSubCount}/{batchFin.totalSubCount} đơn)
                    </span>
                    <span className="font-extrabold text-slate-500 dark:text-slate-400 text-base">
                      0 ₫
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                    Tổng cả {subOrdersCount} đơn gộp
                  </span>
                  <span className="font-extrabold text-indigo-600 dark:text-indigo-400 text-base">
                    {formatCurrency(batchFin.activeTotalAmount)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
