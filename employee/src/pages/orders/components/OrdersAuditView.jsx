import { useState } from 'react';
import { Search, History, Clock } from 'lucide-react';
import { formatShortOrderCode } from '../../../utils/orderFormat';
import { OrderDetailModal } from '../../../components/orders/OrderDetailModal';

const ACTOR_FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'employee', label: 'Nhân viên' },
  { key: 'vendor', label: 'Vendor' },
  { key: 'admin', label: 'Admin' },
  { key: 'client', label: 'Khách hàng' },
];

function getActorRoleClass(actorRole) {
  if (actorRole?.includes('Nhân viên')) {
    return 'bg-[#EEF5F1] text-[#1A3A2C] border-[#B9D6C6] dark:bg-[#1A3A2C]/50 dark:text-[#8BBAA1] dark:border-[#2A5C4A]';
  }
  if (actorRole?.includes('Vendor')) {
    return 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30';
  }
  if (actorRole?.includes('Admin')) {
    return 'bg-[#FBF7EC] text-[#8C6B1F] border-[#E6D39A] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E] dark:border-[#C9A84C]/35';
  }
  return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
}

export default function OrdersAuditView({
  auditHistories,
  auditSearch,
  onAuditSearchChange,
  auditActorFilter,
  onActorFilterChange,
  orders,
  user,
  onOpenConfirm,
  onOpenReject,
  onOpenTransfer,
  onOpenException,
  onBatchConfirm,
  onBatchTransfer,
  batchSubmitting,
  onRefundHandled,
}) {
  const [selectedKey, setSelectedKey] = useState(null);

  const getItemKey = (item, idx) => item.id || `${item.orderId}-${idx}`;
  const selectedItem =
    auditHistories.find((item, idx) => getItemKey(item, idx) === selectedKey) ||
    auditHistories[0] ||
    null;
  const linkedOrder = selectedItem
    ? orders.find(
        (b) =>
          b.id === selectedItem.orderId ||
          (b.subOrders || []).some((so) => so.id === selectedItem.orderId),
      ) || null
    : null;

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={auditSearch}
            onChange={(e) => onAuditSearchChange(e.target.value)}
            placeholder="Tìm theo mã đơn, nhân viên thực hiện hoặc ghi chú..."
            className="w-full text-xs pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]/25 focus:border-[#2A5C4A]"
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

      {/* Main - Sub Split Layout (60% Main / 40% Sub) */}
      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-5 items-start">
        {/* MAIN PANEL (60%): Audit Log List */}
        <div className="min-w-0 bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Nhật ký thao tác ({auditHistories.length})</span>
            <span className="font-normal normal-case text-slate-400">Nhấn dòng để xem chi tiết</span>
          </div>

          {auditHistories.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <History className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="font-semibold text-slate-600 dark:text-slate-300 text-xs">
                Chưa có nhật ký trạng thái nào trong trang hiện tại
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[calc(100vh-14rem)] overflow-y-auto">
              {auditHistories.map((item, idx) => {
                const key = getItemKey(item, idx);
                const isSelected = selectedItem && getItemKey(selectedItem, auditHistories.indexOf(selectedItem)) === key;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedKey(key)}
                    className={`w-full text-left p-3.5 transition cursor-pointer border-l-[3px] text-xs space-y-1.5 ${
                      isSelected
                        ? 'bg-[#EEF5F1]/85 dark:bg-[#1A3A2C]/40 border-l-[#1A3A2C] dark:border-l-[#C9A84C]'
                        : 'border-l-transparent hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E] bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 px-1.5 py-0.5 rounded border border-[#B9D6C6] dark:border-[#2A5C4A] shrink-0"
                          title={item.orderCode}
                        >
                          #{formatShortOrderCode(item.orderCode || item.orderId)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] border shrink-0 ${getActorRoleClass(item.actorRole)}`}
                        >
                          {item.actorRole || 'Hệ thống'}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {new Date(item.createdAt).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        • {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-800 dark:text-white truncate">
                        {item.actorName || 'Thành viên hệ thống'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                        {item.fromStatus || 'Khởi tạo'} →{' '}
                        <strong className="text-[#1A3A2C] dark:text-[#DEC47E] uppercase">
                          {item.toStatus}
                        </strong>
                      </span>
                    </div>

                    {item.note && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        &ldquo;{item.note}&rdquo;
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* SUB PANEL (55%): Selected Audit Detail + Linked Order Detail */}
        <div className="min-w-0 space-y-4">
          {!selectedItem ? (
            <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 py-20 text-center text-slate-400 text-xs">
              Chọn một dòng nhật ký bên trái để xem chi tiết thao tác và đơn hàng liên quan
            </div>
          ) : (
            <>
              <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Chi tiết thao tác đang chọn
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${getActorRoleClass(selectedItem.actorRole)}`}
                    >
                      {selectedItem.actorRole || 'Hệ thống'}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(selectedItem.createdAt).toLocaleString('vi-VN')}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-white">
                    Người thực hiện: {selectedItem.actorName || 'Thành viên hệ thống'}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedItem.fromStatus || 'Khởi tạo'} →{' '}
                    <strong className="text-[#1A3A2C] dark:text-[#DEC47E] uppercase">
                      {selectedItem.toStatus}
                    </strong>
                  </span>
                </div>

                <p className="text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-700/70">
                  &ldquo;{selectedItem.note || 'Không có ghi chú'}&rdquo;
                </p>
              </div>

              <OrderDetailModal
                inline
                order={linkedOrder}
                initialSubOrderId={selectedItem?.orderId || null}
                user={user}
                onOpenConfirm={onOpenConfirm}
                onOpenReject={onOpenReject}
                onOpenTransfer={onOpenTransfer}
                onOpenException={onOpenException}
                onBatchConfirm={onBatchConfirm}
                onBatchTransfer={onBatchTransfer}
                batchSubmitting={batchSubmitting}
                onRefundHandled={onRefundHandled}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
