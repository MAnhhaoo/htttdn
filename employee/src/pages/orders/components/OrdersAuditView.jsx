import { Search, History } from 'lucide-react';
import { formatShortOrderCode } from '../../../utils/orderFormat';

const ACTOR_FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'employee', label: 'Nhân viên' },
  { key: 'vendor', label: 'Vendor' },
  { key: 'admin', label: 'Admin' },
  { key: 'client', label: 'Khách hàng' },
];

export default function OrdersAuditView({
  auditHistories,
  auditSearch,
  onAuditSearchChange,
  auditActorFilter,
  onActorFilterChange,
  onSelectOrderById,
}) {
  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={auditSearch}
            onChange={(e) => onAuditSearchChange(e.target.value)}
            placeholder="Tìm theo mã đơn, nhân viên thực hiện hoặc ghi chú..."
            className="w-full text-xs pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]/25 focus:border-[#2A5C4A]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium mr-1">Vai trò:</span>
          {ACTOR_FILTERS.map((act) => (
            <button
              key={act.key}
              type="button"
              onClick={() => onActorFilterChange(act.key)}
              className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                auditActorFilter === act.key
                  ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {act.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs divide-y divide-slate-100 dark:divide-slate-800">
        {auditHistories.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <History className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
            <p className="font-semibold text-slate-600 dark:text-slate-300 text-xs">
              Chưa có nhật ký trạng thái nào trong trang hiện tại
            </p>
          </div>
        ) : (
          auditHistories.map((item, idx) => (
            <div
              key={item.id || `${item.orderId}-${idx}`}
              className="p-4 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E] bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 px-2 py-0.5 rounded border border-[#B9D6C6] dark:border-[#2A5C4A]"
                    title={item.orderCode}
                  >
                    #{formatShortOrderCode(item.orderCode || item.orderId)}
                  </span>
                  <span className="text-slate-400">•</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                      item.actorRole?.includes('Nhân viên')
                        ? 'bg-[#EEF5F1] text-[#1A3A2C] border-[#B9D6C6] dark:bg-[#1A3A2C]/50 dark:text-[#8BBAA1] dark:border-[#2A5C4A]'
                        : item.actorRole?.includes('Vendor')
                          ? 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30'
                          : item.actorRole?.includes('Admin')
                            ? 'bg-[#FBF7EC] text-[#8C6B1F] border-[#E6D39A] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E] dark:border-[#C9A84C]/35'
                            : 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                    }`}
                  >
                    {item.actorRole || 'Hệ thống'}
                  </span>
                  <span className="font-bold text-slate-800 dark:text-white">
                    {item.actorName || 'Thành viên hệ thống'}
                  </span>
                </div>
                <div className="flex items-center space-x-2 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                  <span>Chuyển trạng thái:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300 uppercase font-mono">
                    {item.fromStatus || 'Khởi tạo'}
                  </span>
                  <span>→</span>
                  <span className="font-bold text-[#1A3A2C] dark:text-[#DEC47E] uppercase font-mono">
                    {item.toStatus}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-lg border border-slate-100 dark:border-slate-700/70 mt-1 max-w-3xl">
                  &ldquo;{item.note || 'Không có ghi chú'}&rdquo;
                </p>
              </div>

              <div className="text-right shrink-0">
                <p className="text-[11px] text-slate-400">
                  {new Date(item.createdAt).toLocaleTimeString('vi-VN')} •{' '}
                  {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectOrderById(item.orderId)}
                  className="mt-2 text-[#1A3A2C] dark:text-[#DEC47E] hover:text-[#2A5C4A] dark:hover:text-[#F0D78C] font-semibold hover:underline cursor-pointer"
                >
                  Xem đơn hàng
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
