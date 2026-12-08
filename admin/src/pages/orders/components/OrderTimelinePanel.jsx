import { Clock } from 'lucide-react';
import { formatDate } from '../../../utils/formatHelpers';
import { getOrderStatusLabel } from '../../../utils/orderHelpers';

export default function OrderTimelinePanel({ statusHistory = [] }) {
  if (!statusHistory || statusHistory.length === 0) return null;

  return (
    <div>
      <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
        <Clock className="w-4 h-4 text-slate-600 shrink-0" />
        Lịch sử đơn hàng &amp; Ghi vết xử lý ({statusHistory.length})
      </h4>
      <div className="space-y-2 border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-900/30 max-h-56 overflow-y-auto">
        {statusHistory.map((hist, index) => {
          const actorLabel = hist.admin
            ? `Admin (${hist.admin.fullName})`
            : hist.employee
              ? `Nhân viên: ${hist.employee.fullName} (${hist.employee.employeeCode || ''})`
              : hist.vendor
                ? `Vendor: ${hist.vendor.storeName || hist.vendor.fullName}`
                : hist.client
                  ? `Khách hàng: ${hist.client.fullName}`
                  : 'Hệ thống tự động';

          return (
            <div key={hist.id || index} className="text-xs p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-slate-400 mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {actorLabel}
                </span>
                <span>{formatDate(hist.createdAt)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-600 dark:text-slate-400">
                  {hist.fromStatus ? getOrderStatusLabel(hist.fromStatus) : 'Đơn mới'} &rarr; {getOrderStatusLabel(hist.toStatus)}
                </span>
              </div>
              {hist.note && (
                <p className="mt-1 text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-1.5 rounded">
                  {hist.note}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
