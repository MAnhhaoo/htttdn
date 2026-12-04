import { Search, Store, Eye, Phone, Check, AlertTriangle, Truck } from 'lucide-react';
import { formatShortOrderCode } from '../../../utils/orderFormat';

function getSlaBadgeMeta(order) {
  const deadlineStr = order.assignedVendor?.slaDeadline;
  if (!deadlineStr) {
    return {
      label: 'Chưa đặt SLA',
      color:
        'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      isOverdue: false,
    };
  }
  const diffMs = new Date(deadlineStr).getTime() - Date.now();
  const diffHours = Math.round(diffMs / (1000 * 3600));

  if (diffMs < 0) {
    return {
      label: `Quá hạn SLA ${Math.abs(diffHours)} giờ!`,
      color:
        'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40',
      isOverdue: true,
    };
  }
  if (order.isVendorSlaWarning || diffHours <= 4) {
    return {
      label: order.isVendorSlaWarning
        ? `Quá 6h chờ kho (${Math.floor(order.vendorElapsedHours)}h)`
        : `Gấp: Còn ${diffHours} giờ`,
      color:
        'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40',
      isOverdue: Boolean(order.isVendorSlaWarning),
    };
  }
  return {
    label: `Còn ${diffHours} giờ (Đúng hạn)`,
    color:
      'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40',
    isOverdue: false,
  };
}

export default function OrdersSlaView({
  slaVendorOrders,
  slaSearch,
  onSlaSearchChange,
  urgingOrderId,
  urgedSuccessMap,
  canHandleException,
  onOpenDetail,
  onUrgeVendor,
  onOpenException,
}) {
  const overdueCount = slaVendorOrders.filter((o) => getSlaBadgeMeta(o).isOverdue).length;

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-r from-[#0E2219] via-[#1A3A2C] to-[#2A5C4A] border border-[#2A5C4A]/60 rounded-2xl p-5 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-[#DEC47E] text-xs font-bold uppercase tracking-wider mb-1">
            <Truck className="w-4 h-4" />
            <span>Giám sát tiến độ xuất kho đối tác</span>
          </div>
          <h2 className="text-lg font-extrabold tracking-tight">
            Theo Dõi Tiến Độ Vendor &amp; Cam Kết SLA
          </h2>
          <p className="text-xs text-[#C6DCD1] mt-1 max-w-2xl leading-relaxed">
            Giám sát thời gian chuẩn bị kiện hàng kể từ lúc chuyển sang trạng thái Đang đóng gói.
            Tự động cảnh báo các đơn chờ xuất kho quá 6 giờ.
          </p>
        </div>
        <div className="flex items-center space-x-4 bg-[#08130E]/45 backdrop-blur-md px-4 py-2.5 rounded-xl border border-[#C9A84C]/30 shrink-0">
          <div className="text-center">
            <p className="text-2xl font-black text-white">{slaVendorOrders.length}</p>
            <p className="text-[10px] text-[#B9D6C6]">Đơn tại Vendor</p>
          </div>
          <div className="h-8 w-px bg-white/15" />
          <div className="text-center">
            <p className="text-2xl font-black text-rose-300">{overdueCount}</p>
            <p className="text-[10px] text-rose-200">Cảnh báo / Quá SLA</p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={slaSearch}
            onChange={(e) => onSlaSearchChange(e.target.value)}
            placeholder="Tìm theo kho Vendor, mã đơn hoặc tên khách hàng..."
            className="w-full text-xs pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]/25 focus:border-[#2A5C4A]"
          />
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Hiển thị{' '}
          <span className="font-bold text-slate-800 dark:text-white">
            {slaVendorOrders.length}
          </span>{' '}
          đơn trong trang hiện tại
        </div>
      </div>

      {slaVendorOrders.length === 0 ? (
        <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center text-slate-400">
          <Store className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
          <p className="font-semibold text-slate-600 dark:text-slate-300 text-xs">
            Không có đơn hàng nào đang chờ theo dõi SLA tại Vendor
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {slaVendorOrders.map((order) => {
            const sla = getSlaBadgeMeta(order);
            return (
              <div
                key={order.id}
                className={`bg-white dark:bg-[#131B17] rounded-2xl border transition p-5 space-y-4 shadow-2xs ${
                  sla.isOverdue
                    ? 'border-rose-300 dark:border-rose-500/50 ring-1 ring-rose-200 dark:ring-rose-500/30 bg-rose-50/10 dark:bg-rose-950/15'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E] text-sm"
                        title={order.orderCode}
                      >
                        #{formatShortOrderCode(order.orderCode || order.id)}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${sla.color}`}
                      >
                        {sla.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Khách hàng:{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {order.receiverName}
                      </span>{' '}
                      ({order.receiverPhone})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(order)}
                    className="p-1.5 text-slate-400 hover:text-[#1A3A2C] dark:hover:text-[#DEC47E] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                    title="Xem chi tiết đơn"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 border border-slate-100 dark:border-slate-700/70 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1.5 font-bold text-slate-800 dark:text-white">
                      <Store className="w-4 h-4 text-[#2A5C4A] dark:text-[#DEC47E]" />
                      <span>{order.assignedVendor?.name || 'Tổng kho MIVA'}</span>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      {order.assignedVendor?.code || 'VND-SYS'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    <span>
                      Trạng thái:{' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        {order.assignedVendor?.vendorStatus || 'Đang đóng gói'}
                      </strong>
                    </span>
                    <span>
                      Bàn giao:{' '}
                      {order.assignedVendor?.transferredAt
                        ? new Date(order.assignedVendor.transferredAt).toLocaleTimeString(
                            'vi-VN',
                            { hour: '2-digit', minute: '2-digit' },
                          )
                        : 'Mới gán'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-3 text-xs">
                  <img
                    src={order.details?.[0]?.imageUrl}
                    alt={order.details?.[0]?.productName}
                    className="w-12 h-12 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-white line-clamp-1">
                      {order.details?.[0]?.productName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {order.details?.[0]?.quantity || 1} sản phẩm • Tổng tiền:{' '}
                      {order.totalAmount?.toLocaleString()} đ
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs gap-2">
                  <button
                    type="button"
                    onClick={() => onUrgeVendor(order)}
                    disabled={urgingOrderId === order.id}
                    className={`px-3 py-1.5 font-semibold rounded-lg transition flex items-center space-x-1 cursor-pointer ${
                      urgedSuccessMap[order.id]
                        ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35'
                        : 'text-[#1A3A2C] dark:text-[#DEC47E] bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 hover:bg-[#DCEBE2] dark:hover:bg-[#1A3A2C]/80'
                    }`}
                  >
                    {urgedSuccessMap[order.id] ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Đã gửi đốc thúc Shop!</span>
                      </>
                    ) : (
                      <>
                        <Phone className="w-3.5 h-3.5" />
                        <span>
                          {urgingOrderId === order.id
                            ? 'Đang gửi...'
                            : 'Đốc thúc kho xuất hàng'}
                        </span>
                      </>
                    )}
                  </button>

                  {canHandleException && (
                    <button
                      type="button"
                      onClick={() => onOpenException(order)}
                      className="px-3 py-1.5 font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 rounded-lg transition flex items-center space-x-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Báo sự cố SLA</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
