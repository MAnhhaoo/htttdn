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
    <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/80 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          Hóa đơn gộp ({subOrders.length} đơn)
        </div>
        <div className="text-xs text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-2.5">
          <span>
            SL: <strong>{batchFin.activeQty} SP</strong>
          </span>
          {batchFin.isPartiallyCancelled && (
            <span className="text-rose-600 dark:text-rose-400 font-medium">
              Hủy {batchFin.cancelledCount}/{batchFin.totalSubCount}
            </span>
          )}
          <span>
            Tổng:{' '}
            <strong className="text-blue-600 dark:text-blue-400">
              {formatCurrency(batchFin.activeTotalAmount)}
            </strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {subOrders.map((so, idx) => {
          const isSelected = idx === selectedSubIndex;
          const isSoCancelled = so.status === 'cancelled';
          const soDetails = so.details || [];
          const soQty = soDetails.reduce((s, d) => s + Number(d.quantity || 0), 0);
          const primaryVendor = extractOrderVendors(so)[0];

          return (
            <button
              key={so.id}
              type="button"
              onClick={() => onSelectSubIndex(idx)}
              className={`text-left px-3 py-2 rounded-lg border transition-all cursor-pointer ${
                isSelected
                  ? 'border-[#1A3A2C] dark:border-[#C9A84C] bg-white dark:bg-slate-900 ring-2 ring-[#2A5C4A]/15 shadow-xs'
                  : isSoCancelled
                    ? 'border-rose-200/80 dark:border-rose-900/50 bg-white/60 dark:bg-slate-900/40 opacity-75 hover:opacity-100'
                    : 'border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                      isSelected
                        ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span
                    className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 truncate"
                    title={so.orderCode || so.id}
                  >
                    #{formatShortOrderCode(so.orderCode || so.id)}
                  </span>
                </div>
                <Badge variant={getOrderStatusBadgeVariant(so.status)} className="text-[10px] py-0 px-1.5 shrink-0">
                  {so.status.toUpperCase()}
                </Badge>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 truncate min-w-0">
                  <Store className="w-3 h-3 text-indigo-500 shrink-0" />
                  <span className="truncate">{primaryVendor?.name || 'MIVA'}</span>
                  <span className="shrink-0">• {soQty} SP</span>
                </span>
                <span
                  className={`font-bold shrink-0 ${
                    isSoCancelled
                      ? 'line-through text-slate-400'
                      : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {formatCurrency(so.totalAmount)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
