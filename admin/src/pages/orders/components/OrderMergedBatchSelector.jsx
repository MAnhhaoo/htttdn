import { Layers, Store } from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatCurrency } from '../../../utils/formatHelpers';
import {
  extractOrderVendors,
  formatShortOrderCode,
  getOrderStatusBadgeVariant,
} from '../../../utils/orderHelpers';

export default function OrderMergedBatchSelector({
  subOrders,
  selectedSubIndex,
  onSelectSubIndex,
  batchFin,
}) {
  return (
    <div className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-600" />
          Hóa đơn gộp gồm {subOrders.length} đơn hàng đặt cùng lượt (Bấm vào từng đơn bên dưới để điều phối chi tiết)
        </div>
        <div className="text-xs text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-3">
          {batchFin.isPartiallyCancelled ? (
            <>
              <span>SL hiệu lực: <strong>{batchFin.activeQty} SP</strong></span>
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                Đã hủy {batchFin.cancelledCount} đơn (-{formatCurrency(batchFin.cancelledAmount)})
              </span>
              <span>
                Thực thu ({batchFin.activeCount}/{batchFin.totalSubCount} đơn):{' '}
                <strong className="text-blue-600 dark:text-blue-400 text-sm">
                  {formatCurrency(batchFin.activeTotalAmount)}
                </strong>{' '}
                <span className="line-through text-slate-400 text-[11px]">
                  {formatCurrency(batchFin.originalTotalAmount)}
                </span>
              </span>
            </>
          ) : batchFin.isAllCancelled ? (
            <>
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                Đã hủy toàn bộ {batchFin.totalSubCount}/{batchFin.totalSubCount} đơn
              </span>
              <span>
                Thực thu: <strong className="text-slate-500 text-sm">0 ₫</strong>{' '}
                <span className="line-through text-slate-400 text-[11px]">
                  {formatCurrency(batchFin.originalTotalAmount)}
                </span>
              </span>
            </>
          ) : (
            <>
              <span>Tổng SL: <strong>{batchFin.activeQty} SP</strong></span>
              <span>Tổng tạm tính: <strong>{formatCurrency(batchFin.activeSubtotalAmount)}</strong></span>
              {batchFin.activeDiscountAmount > 0 && (
                <span className="text-emerald-600 dark:text-emerald-400">
                  Tổng KM: <strong>-{formatCurrency(batchFin.activeDiscountAmount)}</strong>
                </span>
              )}
              <span>
                Tổng cộng ({subOrders.length} đơn):{' '}
                <strong className="text-blue-600 dark:text-blue-400 text-sm">{formatCurrency(batchFin.activeTotalAmount)}</strong>
              </span>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {subOrders.map((so, idx) => {
          const isSelected = idx === selectedSubIndex;
          const isSoCancelled = so.status === 'cancelled';
          const soDetails = so.details || [];
          const soQty = soDetails.reduce((s, d) => s + Number(d.quantity || 0), 0);
          const soSubtotal = Number(so.subtotalAmount ?? so.totalAmount ?? 0);
          const soDiscount = Number(so.discountAmount || 0);
          const soVouchers = so.voucherDetails || [];
          return (
            <div
              key={so.id}
              onClick={() => onSelectSubIndex(idx)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                isSelected
                  ? 'border-[#1A3A2C] dark:border-[#C9A84C] bg-white dark:bg-slate-900 ring-2 ring-[#2A5C4A]/20 shadow-sm'
                  : isSoCancelled
                    ? 'border-rose-200 dark:border-rose-900/50 bg-white/70 dark:bg-slate-900/40 opacity-80 hover:opacity-100'
                    : 'border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 hover:border-[#2A5C4A]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    isSelected ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}>
                    Đơn hàng #{idx + 1}
                  </span>
                  <span
                    className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400"
                    title={so.orderCode || so.id}
                  >
                    #{formatShortOrderCode(so.orderCode || so.id)}
                  </span>
                </div>
                <Badge variant={getOrderStatusBadgeVariant(so.status)}>
                  {so.status.toUpperCase()}
                </Badge>
              </div>

              {extractOrderVendors(so).length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mb-2 text-[11px]">
                  {extractOrderVendors(so).map((v) => (
                    <span
                      key={v.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-medium"
                    >
                      <Store className="w-3 h-3 shrink-0" />
                      {v.name} <span className="font-mono font-bold">({v.vendorCode})</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Danh sách sản phẩm trong đơn con */}
              <div className="space-y-1 text-xs border-t border-slate-100 dark:border-slate-800 pt-2">
                {soDetails.map((d, dIdx) => {
                  const pName = d.productName || d.productVariant?.productColor?.product?.name || 'Sản phẩm';
                  const cName = d.colorName || d.productVariant?.productColor?.color || '';
                  const sName = d.sizeName || d.productVariant?.size || '';
                  return (
                    <div key={d.id || dIdx} className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                      <span className="truncate max-w-[220px]">
                        • {pName} <span className="text-slate-400">({cName}/{sName})</span> <strong>x{d.quantity}</strong>
                      </span>
                      <span className={`font-mono font-medium ${isSoCancelled ? 'line-through text-slate-400' : ''}`}>
                        {formatCurrency(Number(d.price || 0) * Number(d.quantity || 0))}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-500">SL: <strong>{soQty}</strong> • Tạm tính: {formatCurrency(soSubtotal)}</span>
                  {soDiscount > 0 && (
                    <span className="ml-2 text-emerald-600 font-semibold">
                      (KM {soVouchers.map((v) => v.voucher?.code).filter(Boolean).join(', ') || 'Voucher'}: -{formatCurrency(soDiscount)})
                    </span>
                  )}
                </div>
                <div className="text-right">
                  {isSoCancelled ? (
                    <span className="inline-flex items-center gap-1">
                      <span className="line-through text-slate-400 font-semibold">
                        {formatCurrency(so.totalAmount)}
                      </span>
                      <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                        (Không thu)
                      </span>
                    </span>
                  ) : (
                    <span className="font-bold text-blue-600 dark:text-blue-400">
                      {formatCurrency(so.totalAmount)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
