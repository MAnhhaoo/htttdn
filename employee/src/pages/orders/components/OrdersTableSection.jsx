import { Package, AlertTriangle, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { formatShortOrderCode, computeBatchOrderFinancials } from '../../../utils/orderFormat';

const STATUS_PILL = {
  pending: {
    label: 'Chờ xác nhận',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  },
  confirmed: {
    label: 'Đã xác nhận',
    cls: 'bg-[#EEF5F1] text-[#1A3A2C] dark:bg-[#1A3A2C]/50 dark:text-[#8BBAA1]',
  },
  processing: {
    label: 'Đang chuẩn bị',
    cls: 'bg-[#FBF7EC] text-[#8C6B1F] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E]',
  },
  shipping: {
    label: 'Đang giao',
    cls: 'bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300',
  },
  completed: {
    label: 'Hoàn tất',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  cancelled: {
    label: 'Đã hủy',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',
  },
};

export default function OrdersTableSection({
  orders,
  loading,
  selectedOrderId,
  onSelectOrder,
  page,
  totalPages,
  totalItems,
  onPageChange,
}) {
  const windowSize = Math.min(5, totalPages);
  const startPage = Math.max(
    1,
    Math.min(page - Math.floor(windowSize / 2), totalPages - windowSize + 1),
  );

  return (
    <div className="space-y-3">
      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Mã đơn &amp; Thời gian</th>
                <th className="py-2.5 px-3">Sản phẩm</th>
                <th className="py-2.5 px-3 text-center">Trạng thái</th>
                <th className="py-2.5 px-3 text-right">Tổng tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-14 text-center text-slate-400">
                    <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#1A3A2C] dark:text-[#DEC47E] mb-2" />
                    <p className="font-medium text-slate-600 dark:text-slate-300">
                      Đang tải danh sách đơn hàng...
                    </p>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-14 text-center text-slate-400">
                    <Package className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                    <p className="font-medium text-slate-600 dark:text-slate-300">
                      Không tìm thấy đơn hàng nào phù hợp
                    </p>
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const isSelected = selectedOrderId === order.id;
                  const subOrders = order.subOrders?.length > 0 ? order.subOrders : [order];
                  const isMerged = subOrders.length > 1;
                  const batchFin = computeBatchOrderFinancials(subOrders);
                  const allDetails = subOrders.flatMap((so) => so.details || []);
                  const firstDetail = allDetails[0];
                  const hasAnyException = subOrders.some((so) => Boolean(so.exception));
                  const firstException = subOrders.find((so) => so.exception)?.exception;

                  return (
                    <tr
                      key={order.id}
                      onClick={() => onSelectOrder(order)}
                      className={`transition cursor-pointer border-l-[3px] ${
                        isSelected
                          ? 'bg-[#EEF5F1]/85 dark:bg-[#1A3A2C]/40 border-l-[#1A3A2C] dark:border-l-[#C9A84C]'
                          : 'border-l-transparent hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <div
                            className="font-mono font-bold text-xs text-[#1A3A2C] dark:text-[#DEC47E] flex items-center gap-0.5"
                            title={order.orderCode || order.id}
                          >
                            <span className="text-slate-400">#</span>
                            <span>{formatShortOrderCode(order.orderCode || order.id)}</span>
                          </div>
                          {isMerged && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              {subOrders.length} đơn
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          {new Date(order.createdAt).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          • {new Date(order.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                        {hasAnyException && firstException && (
                          <div className="mt-1 inline-flex items-center space-x-1 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-1.5 py-0.5 rounded font-bold">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[110px]">{firstException.title}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 max-w-[240px]">
                        <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                          {firstDetail?.productName || 'Sản phẩm'}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {allDetails.length > 1
                            ? `+ ${allDetails.length - 1} sản phẩm khác`
                            : `${firstDetail?.colorName || ''}${firstDetail?.sizeName ? ` • Size ${firstDetail.sizeName}` : ''}`}
                        </p>
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {(() => {
                          const pill = STATUS_PILL[order.status] || {
                            label: order.status || '—',
                            cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                          };
                          return (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${pill.cls}`}
                            >
                              {pill.label}
                            </span>
                          );
                        })()}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {(isMerged ? batchFin.activeTotalAmount : order.totalAmount)?.toLocaleString()} đ
                        </p>
                        <span
                          className={`text-[10px] uppercase font-mono ${
                            order.paymentMethod === 'cod'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {order.paymentMethod}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#131B17] rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Trang <strong className="text-slate-800 dark:text-white">{page}</strong> / {totalPages} ({totalItems} đơn)
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            {Array.from({ length: windowSize }, (_, i) => startPage + i).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                  p === page
                    ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
