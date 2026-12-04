import { Wallet, ShoppingBag, Sparkles } from 'lucide-react';
import { formatPrice } from '../../../utils/formatPrice';

export default function OrderSpendingSummary({ spendingSummary }) {
  if (!spendingSummary) return null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="p-4 rounded-2xl bg-white dark:bg-dark-card border border-light-border dark:border-dark-border shadow-xs flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center shrink-0">
          <Wallet className="w-5 h-5" />
        </div>
        <div>
          <p className="text-[11px] uppercase font-semibold text-light-muted dark:text-dark-muted">
            Tổng chi tiêu
          </p>
          <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatPrice(spendingSummary.totalSpent || 0)}
          </p>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white dark:bg-dark-card border border-light-border dark:border-dark-border shadow-xs flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center shrink-0">
          <ShoppingBag className="w-5 h-5" />
        </div>
        <div>
          <p className="text-[11px] uppercase font-semibold text-light-muted dark:text-dark-muted">
            Tổng đã mua
          </p>
          <p className="text-lg font-extrabold text-light-text dark:text-dark-text">
            {spendingSummary.totalItemsPurchased || 0} SP{' '}
            <span className="text-xs font-normal text-light-muted">
              ({spendingSummary.activeOrders || 0} đơn)
            </span>
          </p>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white dark:bg-dark-card border border-light-border dark:border-dark-border shadow-xs flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div>
          <p className="text-[11px] uppercase font-semibold text-light-muted dark:text-dark-muted">
            Tổng tiết kiệm (KM &amp; Voucher)
          </p>
          <p className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
            {formatPrice(spendingSummary.totalSaved || 0)}
          </p>
        </div>
      </div>
    </div>
  );
}
