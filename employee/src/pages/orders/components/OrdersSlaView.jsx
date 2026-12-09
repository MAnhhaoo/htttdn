import { useState } from 'react';
import { Search, Store, Phone, Check, AlertTriangle, Truck } from 'lucide-react';
import { formatShortOrderCode, computeBatchOrderFinancials } from '../../../utils/orderFormat';
import { OrderDetailModal } from '../../../components/orders/OrderDetailModal';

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
  onUrgeVendor,
  onOpenException,
  user,
  onOpenConfirm,
  onOpenReject,
  onOpenTransfer,
  onBatchConfirm,
  onBatchTransfer,
  batchSubmitting,
  onRefundHandled,
}) {
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [activeSubOrderId, setActiveSubOrderId] = useState(null);
  const selectedOrder =
    slaVendorOrders.find((o) => o.id === selectedOrderId) || slaVendorOrders[0] || null;
  const selectedSubOrders =
    selectedOrder?.subOrders?.length > 0
      ? selectedOrder.subOrders
      : selectedOrder
        ? [selectedOrder]
        : [];
  const activeSlaTarget =
    selectedSubOrders.find((so) => so.id === activeSubOrderId) || selectedSubOrders[0] || null;
  const overdueCount = slaVendorOrders.filter((o) => {
    const subs = o.subOrders?.length > 0 ? o.subOrders : [o];
    return subs.some((so) => getSlaBadgeMeta(so).isOverdue);
  }).length;
  const selectedSla = activeSlaTarget ? getSlaBadgeMeta(activeSlaTarget) : null;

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
            Nhấn trực tiếp từng đơn bên trái để xem chi tiết tiến độ kho, đốc thúc xuất hàng và xử lý sự cố SLA ngay bên phải.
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

      {/* Main - Sub Split Layout (60% Main / 40% Sub) */}
      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-5 items-start">
        {/* MAIN PANEL (60%): SLA Orders List */}
        <div className="min-w-0 bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={slaSearch}
                onChange={(e) => onSlaSearchChange(e.target.value)}
                placeholder="Tìm kho Vendor, mã đơn hoặc khách hàng..."
                className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]/25 focus:border-[#2A5C4A]"
              />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Hiển thị <strong className="text-slate-800 dark:text-white">{slaVendorOrders.length}</strong> đơn trong trang hiện tại
            </div>
          </div>

          {slaVendorOrders.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <Store className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="font-semibold text-slate-600 dark:text-slate-300 text-xs">
                Không có đơn hàng nào đang chờ theo dõi SLA tại Vendor
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[calc(100vh-14rem)] overflow-y-auto">
              {slaVendorOrders.map((order) => {
                const subOrders = order.subOrders?.length > 0 ? order.subOrders : [order];
                const isMerged = subOrders.length > 1;
                const batchFin = computeBatchOrderFinancials(subOrders);
                const worstSub = subOrders.find((so) => getSlaBadgeMeta(so).isOverdue) || subOrders[0];
                const sla = getSlaBadgeMeta(worstSub);
                const allDetails = subOrders.flatMap((so) => so.details || []);
                const isSelected = selectedOrder?.id === order.id;

                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrderId(order.id);
                      setActiveSubOrderId(subOrders[0]?.id || null);
                    }}
                    className={`w-full text-left p-3.5 transition cursor-pointer border-l-[3px] space-y-2 ${
                      isSelected
                        ? 'bg-[#EEF5F1]/85 dark:bg-[#1A3A2C]/40 border-l-[#1A3A2C] dark:border-l-[#C9A84C]'
                        : sla.isOverdue
                          ? 'border-l-rose-400 bg-rose-50/20 dark:bg-rose-950/15 hover:bg-rose-50/40'
                          : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E] text-xs"
                          title={order.orderCode}
                        >
                          #{formatShortOrderCode(order.orderCode || order.id)}
                        </span>
                        {isMerged && (
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            {subOrders.length} đơn
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${sla.color}`}
                      >
                        {sla.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-white truncate">
                        {allDetails[0]?.productName || 'Sản phẩm'}
                        {allDetails.length > 1 ? ` (+${allDetails.length - 1} SP)` : ''}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white shrink-0">
                        {(isMerged ? batchFin.activeTotalAmount : order.totalAmount)?.toLocaleString()} đ
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Store className="w-3 h-3 text-[#2A5C4A] dark:text-[#DEC47E] shrink-0" />
                        <span className="truncate">{worstSub.assignedVendor?.name || 'Tổng kho MIVA'}</span>
                      </span>
                      <span className="shrink-0">
                        {worstSub.assignedVendor?.vendorStatus || 'Đang đóng gói'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* SUB PANEL (55%): SLA Controls + Inline Order Detail */}
        <div className="min-w-0 space-y-4">
          {!selectedOrder ? (
            <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 py-20 text-center text-slate-400 text-xs">
              Chọn một đơn hàng bên trái để xem chi tiết SLA và thao tác
            </div>
          ) : (
            <>
              {/* SLA Action Strip */}
              <div
                className={`bg-white dark:bg-[#131B17] rounded-2xl border p-4 shadow-2xs space-y-3 ${
                  selectedSla?.isOverdue
                    ? 'border-rose-300 dark:border-rose-500/50'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Store className="w-4 h-4 text-[#2A5C4A] dark:text-[#DEC47E] shrink-0" />
                    <span className="font-bold text-sm text-slate-800 dark:text-white truncate">
                      {activeSlaTarget?.assignedVendor?.name || 'Tổng kho MIVA'}
                    </span>
                    <span
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate max-w-[200px]"
                      title={activeSlaTarget?.assignedVendor?.email || activeSlaTarget?.assignedVendor?.code || 'VND-SYS'}
                    >
                      {activeSlaTarget?.assignedVendor?.email || activeSlaTarget?.assignedVendor?.code || 'VND-SYS'}
                    </span>
                  </div>
                  {selectedSla && (
                    <span
                      className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold border ${selectedSla.color}`}
                    >
                      {selectedSla.label}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Trạng thái kho:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {activeSlaTarget?.assignedVendor?.vendorStatus || 'Đang đóng gói'}
                    </strong>
                  </span>
                  <span>
                    Bàn giao:{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {activeSlaTarget?.assignedVendor?.transferredAt
                        ? new Date(activeSlaTarget.assignedVendor.transferredAt).toLocaleString('vi-VN')
                        : 'Mới gán'}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => activeSlaTarget && onUrgeVendor(activeSlaTarget)}
                    disabled={!activeSlaTarget || urgingOrderId === activeSlaTarget.id}
                    className={`px-3 py-1.5 font-semibold rounded-lg transition flex items-center space-x-1.5 cursor-pointer ${
                      activeSlaTarget && urgedSuccessMap[activeSlaTarget.id]
                        ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35'
                        : 'text-[#1A3A2C] dark:text-[#DEC47E] bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 hover:bg-[#DCEBE2] dark:hover:bg-[#1A3A2C]/80'
                    }`}
                  >
                    {activeSlaTarget && urgedSuccessMap[activeSlaTarget.id] ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Đã gửi đốc thúc Shop!</span>
                      </>
                    ) : (
                      <>
                        <Phone className="w-3.5 h-3.5" />
                        <span>
                          {activeSlaTarget && urgingOrderId === activeSlaTarget.id
                            ? 'Đang gửi...'
                            : 'Đốc thúc kho xuất hàng'}
                        </span>
                      </>
                    )}
                  </button>

                  {canHandleException && activeSlaTarget && (
                    <button
                      type="button"
                      onClick={() => onOpenException(activeSlaTarget)}
                      className="px-3 py-1.5 font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 rounded-lg transition flex items-center space-x-1.5 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Báo sự cố SLA</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Order Detail */}
              <OrderDetailModal
                inline
                order={selectedOrder}
                user={user}
                onActiveSubOrderChange={(so) => setActiveSubOrderId(so?.id || null)}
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
