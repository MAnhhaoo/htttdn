import {
  Package,
  CheckCircle2,
  AlertOctagon,
  Send,
  AlertTriangle,
  Clock,
  ChevronLeft,
  ChevronRight,
  Store,
  Eye,
  Loader2,
  Truck,
} from 'lucide-react';
import { formatShortOrderCode } from '../../../utils/orderFormat';

const STATUS_BADGE = {
  pending: {
    label: 'Chờ xác nhận',
    class:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  confirmed: {
    label: 'Đã xác nhận',
    class:
      'bg-[#EEF5F1] text-[#1A3A2C] border-[#B9D6C6] dark:bg-[#1A3A2C]/50 dark:text-[#8BBAA1] dark:border-[#2A5C4A]',
  },
  processing: {
    label: 'Vendor xử lý',
    class:
      'bg-[#FBF7EC] text-[#8C6B1F] border-[#E6D39A] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E] dark:border-[#C9A84C]/35',
  },
  shipping: {
    label: 'Đang giao hàng',
    class:
      'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  },
  completed: {
    label: 'Hoàn tất',
    class:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  cancelled: {
    label: 'Từ chối / Hủy',
    class:
      'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
};

export default function OrdersTableSection({
  orders,
  loading,
  canDispatch,
  canHandleException,
  onOpenDetail,
  onOpenAction,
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
    <>
      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Mã đơn &amp; Thời gian</th>
                <th className="py-3 px-4">Khách hàng &amp; Khu vực</th>
                <th className="py-3 px-4">Sản phẩm</th>
                <th className="py-3 px-4 text-right">Tổng tiền</th>
                <th className="py-3 px-4 text-center">Trạng thái</th>
                <th className="py-3 px-4">Vendor &amp; SLA</th>
                <th className="py-3 px-4">Nhân viên vận chuyển</th>
                <th className="py-3 px-4 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#1A3A2C] dark:text-[#DEC47E] mb-2" />
                    <p className="font-medium text-slate-600 dark:text-slate-300">
                      Đang tải danh sách đơn hàng...
                    </p>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Package className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                    <p className="font-medium text-slate-600 dark:text-slate-300">
                      Không tìm thấy đơn hàng nào phù hợp
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Thử thay đổi bộ lọc trạng thái, phạm vi hoặc từ khóa tìm kiếm
                    </p>
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const statusBadge = STATUS_BADGE[order.status] || STATUS_BADGE.pending;
                  const carrierEmp = order.assignedCarrier;

                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(order)}
                          className="font-mono font-bold text-xs text-[#1A3A2C] dark:text-[#DEC47E] hover:text-[#2A5C4A] dark:hover:text-[#F0D78C] hover:underline flex items-center gap-0.5 group cursor-pointer"
                          title={`Mã đầy đủ: ${order.orderCode || order.id} - Nhấp để xem chi tiết`}
                        >
                          <span className="text-slate-400 group-hover:text-[#2A5C4A] dark:group-hover:text-[#DEC47E]">
                            #
                          </span>
                          <span>{formatShortOrderCode(order.orderCode || order.id)}</span>
                        </button>
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          {new Date(order.createdAt).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          • {new Date(order.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                        {order.exception && (
                          <div className="mt-1 inline-flex items-center space-x-1 text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-1.5 py-0.5 rounded font-bold">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span className="line-clamp-1">{order.exception.title}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-800 dark:text-white">
                          {order.receiverName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {order.receiverPhone}
                        </p>
                        <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {order.region === 'region_north'
                            ? 'Miền Bắc'
                            : order.region === 'region_central'
                              ? 'Miền Trung'
                              : 'Miền Nam'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="font-medium text-slate-800 dark:text-slate-100 line-clamp-1">
                          {order.details?.[0]?.productName || 'Sản phẩm'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {order.details?.length > 1
                            ? `+ ${order.details.length - 1} sản phẩm khác`
                            : `${order.details?.[0]?.colorName || ''} • Size ${order.details?.[0]?.sizeName || ''}`}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {order.totalAmount?.toLocaleString()} đ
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

                      <td className="py-3.5 px-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`inline-block px-2.5 py-1 text-[11px] font-bold rounded-full border ${statusBadge.class}`}
                          >
                            {statusBadge.label}
                          </span>
                          {order.refundRequest?.status === 'pending' && (
                            <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40">
                              {order.refundRequest.type === 'cancel_refund'
                                ? 'YC hủy & hoàn tiền'
                                : 'YC hoàn tiền'}
                            </span>
                          )}
                          {order.paymentStatus === 'refunded' && (
                            <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40">
                              Đã hoàn tiền
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {order.orderVendors?.length > 0 || order.assignedVendor ? (
                          <div>
                            <p className="font-semibold text-slate-800 dark:text-white text-[11px] flex items-center space-x-1">
                              <Store className="w-3 h-3 text-[#2A5C4A] dark:text-[#DEC47E] shrink-0" />
                              <span className="line-clamp-1">
                                {order.orderVendors?.[0]?.name || order.assignedVendor?.name}
                              </span>
                            </p>
                            <div className="flex flex-wrap items-center gap-1 mt-0.5">
                              <span className="text-[10px] text-[#1A3A2C] dark:text-[#8BBAA1] bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 px-1 rounded font-semibold">
                                {order.orderVendors?.[0]?.code || order.assignedVendor?.code}
                              </span>
                              {order.orderVendors?.length > 1 && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1 rounded font-medium">
                                  +{order.orderVendors.length - 1} đối tác
                                </span>
                              )}
                              {order.isVendorSlaWarning && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-1.5 py-0.2 rounded-full"
                                  title="Đơn đã bàn giao cho Vendor quá 6 giờ nhưng chưa xuất kho"
                                >
                                  <Clock className="w-2.5 h-2.5" />
                                  Quá SLA &gt;6h ({Math.floor(order.vendorElapsedHours)}h)
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Chưa bàn giao</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {carrierEmp ? (
                          <div>
                            <p className="font-semibold text-slate-800 dark:text-white text-[11px] flex items-center space-x-1">
                              <Truck className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#DEC47E] shrink-0" />
                              <span className="line-clamp-1">{carrierEmp.fullName}</span>
                            </p>
                            <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                              {carrierEmp.employeeCode && (
                                <span className="text-[10px] text-[#8C6B1F] dark:text-[#DEC47E] bg-[#FBF7EC] dark:bg-[#C9A84C]/15 px-1 py-0.2 rounded font-mono font-medium">
                                  {carrierEmp.employeeCode}
                                </span>
                              )}
                              {carrierEmp.department && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1 py-0.2 rounded">
                                  {carrierEmp.department}
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-block text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-1.5 py-0.5 rounded">
                            Chưa phân công bưu tá
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(order)}
                            title="Xem chi tiết"
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-[#1A3A2C] dark:hover:text-[#DEC47E] hover:bg-[#EEF5F1] dark:hover:bg-[#1A3A2C]/50 rounded-lg transition cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {order.status === 'pending' && canDispatch && (
                            <button
                              type="button"
                              onClick={() => onOpenAction(order, 'confirm')}
                              title="Duyệt đơn hàng hợp lệ"
                              className="px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition flex items-center space-x-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Duyệt đơn</span>
                            </button>
                          )}

                          {order.status === 'pending' && canHandleException && (
                            <button
                              type="button"
                              onClick={() => onOpenAction(order, 'reject')}
                              title="Từ chối theo quy tắc ngoại lệ"
                              className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition cursor-pointer"
                            >
                              <AlertOctagon className="w-4 h-4" />
                            </button>
                          )}

                          {order.status === 'confirmed' && canDispatch && (
                            <button
                              type="button"
                              onClick={() => onOpenAction(order, 'transfer')}
                              title="Chuyển đơn cho đối tác Vendor chuẩn bị hàng"
                              className="px-2.5 py-1 text-[11px] font-bold text-white bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] rounded-lg shadow-xs transition flex items-center space-x-1 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5 text-[#DEC47E]" />
                              <span>Chuyển Vendor</span>
                            </button>
                          )}

                          {canHandleException && (
                            <button
                              type="button"
                              onClick={() => onOpenAction(order, 'exception')}
                              title="Xử lý / Báo sự cố ngoại lệ"
                              className="p-1.5 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/15 rounded-lg transition cursor-pointer"
                            >
                              <AlertTriangle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Bar */}
      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xs">
        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          Hiển thị trang{' '}
          <span className="font-bold text-slate-800 dark:text-white">{page}</span> /{' '}
          <span className="font-bold text-slate-800 dark:text-white">{totalPages}</span> (Tổng
          cộng <span className="font-bold text-[#1A3A2C] dark:text-[#DEC47E]">{totalItems}</span>{' '}
          đơn hàng)
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => page > 1 && onPageChange(page - 1)}
            disabled={page <= 1 || loading}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Trang trước</span>
          </button>

          <div className="flex items-center space-x-1">
            {Array.from({ length: windowSize }, (_, i) => {
              const pageNum = startPage + i;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => onPageChange(pageNum)}
                  className={`w-8 h-8 rounded-xl text-xs font-bold transition cursor-pointer ${
                    page === pageNum
                      ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {pageNum}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => page < totalPages && onPageChange(page + 1)}
            disabled={page >= totalPages || loading}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <span>Trang sau</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );
}
