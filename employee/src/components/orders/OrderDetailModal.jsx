import { useState } from 'react';
import {
  X,
  User,
  CreditCard,
  CheckCircle2,
  AlertOctagon,
  Send,
  AlertTriangle,
  History,
  Store,
  ShieldCheck,
  Package,
  UserCheck,
} from 'lucide-react';
import { useToast } from '@shared/components/ui';
import { ordersApi } from '../../api/axiosClient';
import { useAuth } from '../../contexts/AuthContext';
import { formatShortOrderCode, computeBatchOrderFinancials } from '../../utils/orderFormat';

const STATUS_CONFIG = {
  pending: {
    label: 'Chờ xác nhận',
    color:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  confirmed: {
    label: 'Đã xác nhận',
    color:
      'bg-[#EEF5F1] text-[#1A3A2C] border-[#B9D6C6] dark:bg-[#1A3A2C]/50 dark:text-[#8BBAA1] dark:border-[#2A5C4A]',
  },
  processing: {
    label: 'Vendor đang xử lý',
    color:
      'bg-[#FBF7EC] text-[#8C6B1F] border-[#E6D39A] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E] dark:border-[#C9A84C]/35',
  },
  shipping: {
    label: 'Đang vận chuyển',
    color:
      'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  },
  completed: {
    label: 'Đã hoàn thành',
    color:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  cancelled: {
    label: 'Đã hủy / Từ chối',
    color:
      'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
};

const getActorBadge = (actorRole) => {
  if (actorRole?.includes('Nhân viên')) {
    return 'bg-[#EEF5F1] text-[#1A3A2C] border-[#B9D6C6] dark:bg-[#1A3A2C]/50 dark:text-[#8BBAA1] dark:border-[#2A5C4A]';
  }
  if (actorRole?.includes('Admin')) {
    return 'bg-[#FBF7EC] text-[#8C6B1F] border-[#E6D39A] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E] dark:border-[#C9A84C]/35';
  }
  if (actorRole?.includes('Vendor')) {
    return 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30';
  }
  if (actorRole?.includes('Khách hàng')) {
    return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
};

export const OrderDetailModal = ({
  order: rawOrder,
  user: propUser,
  isOpen,
  onClose,
  onOpenConfirm,
  onOpenReject,
  onOpenTransfer,
  onOpenException,
  onBatchConfirm,
  onBatchTransfer,
  batchSubmitting = false,
  initialSubOrderId = null,
  onActiveSubOrderChange,
  onRefundHandled,
  inline = false,
}) => {
  const { toast } = useToast();
  const [decidingRefund, setDecidingRefund] = useState(false);
  const [isRejectingRefund, setIsRejectingRefund] = useState(false);
  const [rejectReason, setRejectReason] = useState('Chưa đủ điều kiện hoàn tiền');
  const [selectedSubIndex, setSelectedSubIndex] = useState(0);
  const [selectedRowKey, setSelectedRowKey] = useState(null);
  const { user: authUser } = useAuth();
  const currentUser = propUser || authUser;

  const resetKey = `${rawOrder?.id || ''}|${initialSubOrderId || ''}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    const list = rawOrder?.subOrders?.length > 0 ? rawOrder.subOrders : rawOrder ? [rawOrder] : [];
    const initIdx = initialSubOrderId
      ? Math.max(0, list.findIndex((so) => so.id === initialSubOrderId))
      : 0;
    setSelectedSubIndex(initIdx);
    setSelectedRowKey(null);
  }

  if (!inline && (!isOpen || !rawOrder)) return null;
  if (inline && !rawOrder) {
    return (
      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs py-24 px-6 flex flex-col items-center justify-center text-center text-slate-400">
        <Package className="w-10 h-10 mb-2 opacity-30" />
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Chọn một đơn hàng ở danh sách bên trái để xem chi tiết
        </p>
      </div>
    );
  }

  const subOrders = rawOrder.subOrders?.length > 0 ? rawOrder.subOrders : [rawOrder];
  const isMergedGroup = subOrders.length > 1;
  const activeSubIndex = selectedSubIndex < subOrders.length ? selectedSubIndex : 0;
  const order = subOrders[activeSubIndex] || subOrders[0];
  const batchFin = computeBatchOrderFinancials(subOrders);

  const allProductRows = subOrders.flatMap((so, subIdx) => {
    const soShortCode = formatShortOrderCode(so.orderCode || so.id);
    return (so.details || []).map((item, itemIdx) => ({
      ...item,
      rowKey: `${subIdx}-${item.id || itemIdx}`,
      subIndex: subIdx,
      subOrderId: so.id,
      subOrderShortCode: soShortCode,
      subOrderStatus: so.status,
    }));
  });

  const selectedProductItem =
    allProductRows.find((r) => r.rowKey === selectedRowKey) ||
    allProductRows.find((r) => r.subIndex === activeSubIndex) ||
    allProductRows[0] ||
    null;

  const handleSelectProductRow = (row) => {
    setSelectedRowKey(row.rowKey);
    setSelectedSubIndex(row.subIndex);
    onActiveSubOrderChange?.(subOrders[row.subIndex]);
  };

  const statusInfo = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;

  const canDispatch =
    currentUser?.department?.includes('Điều phối') || currentUser?.role === 'admin';
  const canHandleException =
    currentUser?.department?.includes('Sự cố') || currentUser?.role === 'admin';

  const pendingSubOrders = subOrders.filter((so) => so.status === 'pending');
  const confirmedSubOrders = subOrders.filter((so) => so.status === 'confirmed');

  const showBatchConfirmBtn = isMergedGroup && canDispatch && pendingSubOrders.length > 1 && Boolean(onBatchConfirm);
  const showBatchTransferBtn = isMergedGroup && canDispatch && confirmedSubOrders.length > 1 && Boolean(onBatchTransfer);
  const showConfirmBtn = order.status === 'pending' && canDispatch;
  const showRejectBtn = order.status === 'pending' && canHandleException;
  const showTransferBtn = order.status === 'confirmed' && canDispatch;
  const showExceptionBtn = canHandleException;
  const hasAnyAction =
    showBatchConfirmBtn ||
    showBatchTransferBtn ||
    showConfirmBtn ||
    showRejectBtn ||
    showTransferBtn ||
    showExceptionBtn;

  const handleRefundDecision = async (action, explicitNote) => {
    const isApprove = action === 'approve';
    const note = isApprove ? '' : (explicitNote ?? rejectReason).trim();
    if (!isApprove && !note) {
      toast.warning('Vui lòng nhập lý do từ chối yêu cầu hoàn tiền');
      return;
    }
    try {
      setDecidingRefund(true);
      await ordersApi.decideRefund(order.id, { action, note: note || undefined });
      toast.success(
        isApprove
          ? 'Đã chấp thuận và hoàn trả tiền cho khách hàng!'
          : 'Đã từ chối yêu cầu hoàn tiền.',
      );
      setIsRejectingRefund(false);
      onRefundHandled?.();
      if (!inline) onClose?.();
    } catch (err) {
      toast.error(`Lỗi xử lý yêu cầu: ${err.response?.data?.message || err.message}`);
    } finally {
      setDecidingRefund(false);
    }
  };

  const panelContent = (
    <div
      className={
        inline
          ? 'bg-white dark:bg-[#131B17] rounded-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xs lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] flex flex-col overflow-hidden'
          : 'bg-white dark:bg-[#131B17] rounded-2xl max-w-4xl w-full max-h-[90vh] shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150'
      }
    >
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 shrink-0">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="p-2 bg-[#EEF5F1] text-[#1A3A2C] dark:bg-[#1A3A2C]/60 dark:text-[#DEC47E] rounded-xl border border-[#B9D6C6]/60 dark:border-[#2A5C4A]/60 shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                {isMergedGroup
                  ? `Hóa đơn gộp (${subOrders.length} đơn) • Đơn #${activeSubIndex + 1}`
                  : 'Chi Tiết Đơn Hàng'}
              </h3>
              <span
                className="font-mono font-bold text-xs sm:text-sm text-[#1A3A2C] dark:text-[#DEC47E] bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 rounded"
                title={order.orderCode || order.id}
              >
                #{formatShortOrderCode(order.orderCode || order.id)}
              </span>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${statusInfo.color}`}
              >
                {statusInfo.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Khởi tạo: {new Date(order.createdAt).toLocaleString('vi-VN')}
            </p>
          </div>
        </div>
        {!inline && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="p-5 overflow-y-auto space-y-5 flex-1 custom-scrollbar">
          {/* 1. DANH SÁCH SẢN PHẨM TRÊN ĐẦU (MỖI SẢN PHẨM 1 DÒNG NGANG - NHẤN ĐỂ XEM CHI TIẾT ĐƠN CON BÊN DƯỚI) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#DEC47E]" />
                {isMergedGroup
                  ? `Sản phẩm trong hóa đơn (${subOrders.length} đơn • ${allProductRows.length} SP)`
                  : `Danh sách sản phẩm trong đơn (${allProductRows.length})`}
              </h4>
              <span className="text-[11px] text-slate-400">
                {isMergedGroup ? 'Nhấn từng sản phẩm để xem chi tiết đơn con' : 'Nhấn vào sản phẩm để xem chi tiết'}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1713] overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
              {allProductRows.map((item) => {
                const isItemSelected = selectedProductItem?.rowKey === item.rowKey;
                const itemStatusMeta = STATUS_CONFIG[item.subOrderStatus] || STATUS_CONFIG.pending;
                return (
                  <button
                    key={item.rowKey}
                    type="button"
                    onClick={() => handleSelectProductRow(item)}
                    className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors cursor-pointer border-l-[3px] ${
                      isItemSelected
                        ? 'bg-[#EEF5F1]/85 dark:bg-[#1A3A2C]/40 border-l-[#1A3A2C] dark:border-l-[#C9A84C]'
                        : 'border-l-transparent hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      className="w-10 h-10 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isMergedGroup && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              isItemSelected
                                ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            #{item.subIndex + 1}
                          </span>
                        )}
                        <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                          {item.productName}
                        </p>
                        {isMergedGroup && (
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold border shrink-0 ${itemStatusMeta.color}`}
                          >
                            {itemStatusMeta.label}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>
                          {item.colorName}
                          {item.sizeName ? ` • Size ${item.sizeName}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#1A3A2C] dark:text-[#DEC47E]">
                          <Store className="w-3 h-3 shrink-0" />
                          {item.vendorName || 'Kho trung tâm'}
                        </span>
                        {isMergedGroup && (
                          <span className="font-mono text-slate-400">#{item.subOrderShortCode}</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-bold ${
                          item.subOrderStatus === 'cancelled'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {(item.price * item.quantity)?.toLocaleString()} đ
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {item.price?.toLocaleString()} đ × {item.quantity}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedProductItem && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Chi tiết sản phẩm đang chọn
                  {isMergedGroup
                    ? ` • Đơn #${activeSubIndex + 1} (#${selectedProductItem.subOrderShortCode})`
                    : ''}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800 dark:text-white">
                      {selectedProductItem.productName}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {selectedProductItem.colorName ? ` • ${selectedProductItem.colorName}` : ''}
                      {selectedProductItem.sizeName ? ` • Size ${selectedProductItem.sizeName}` : ''}
                      {selectedProductItem.vendorName ? ` • ${selectedProductItem.vendorName}` : ''}
                      {selectedProductItem.vendorEmail || selectedProductItem.vendorCode
                        ? ` (${selectedProductItem.vendorEmail || selectedProductItem.vendorCode})`
                        : ''}
                    </span>
                  </div>
                  <div className="shrink-0 font-semibold text-slate-700 dark:text-slate-200">
                    {selectedProductItem.price?.toLocaleString()} đ × {selectedProductItem.quantity} ={' '}
                    <strong className="text-[#1A3A2C] dark:text-[#DEC47E]">
                      {(selectedProductItem.price * selectedProductItem.quantity)?.toLocaleString()} đ
                    </strong>
                  </div>
                </div>
              </div>
            )}

            <div className="bg-slate-50/70 dark:bg-slate-800/50 rounded-xl px-3.5 py-2.5 border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-slate-500 dark:text-slate-400">
                <span>
                  Tạm tính:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {order.subtotalAmount?.toLocaleString()} đ
                  </strong>
                </span>
                {Number(order.discountAmount) > 0 && (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Giảm giá: <strong>-{order.discountAmount?.toLocaleString()} đ</strong>
                  </span>
                )}
                <span>
                  Vận chuyển:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {Number(order.shippingFee) > 0 ? `+${order.shippingFee?.toLocaleString()} đ` : 'Miễn phí'}
                  </strong>
                </span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/80 dark:border-slate-700">
                <span className="font-bold text-slate-800 dark:text-white">
                  {isMergedGroup ? `Thành tiền đơn #${activeSubIndex + 1}` : 'Tổng thanh toán'}
                </span>
                <span className="font-bold text-sm text-[#1A3A2C] dark:text-[#DEC47E]">
                  {order.totalAmount?.toLocaleString()} đ
                </span>
              </div>
              {isMergedGroup && (
                <div className="flex items-center justify-between pt-1 border-t border-slate-200/80 dark:border-slate-700 text-xs">
                  <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                    Tổng cả {subOrders.length} đơn gộp
                  </span>
                  <span className="font-extrabold text-indigo-600 dark:text-indigo-400 text-sm">
                    {batchFin.activeTotalAmount?.toLocaleString()} đ
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-dashed border-slate-200 dark:border-slate-800 pt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[#EEF5F1]/70 dark:bg-[#1A3A2C]/25 border border-[#B9D6C6] dark:border-[#2A5C4A]/50 rounded-xl">
            <div className="flex items-center space-x-2 text-xs text-[#1A3A2C] dark:text-[#B9D6C6] font-medium">
              <ShieldCheck className="w-4 h-4 text-[#2A5C4A] dark:text-[#DEC47E] shrink-0" />
              <span>
                Thao tác trong phạm vi quyền hạn ({currentUser?.department || 'Nhân viên'}):
              </span>
            </div>
            {hasAnyAction ? (
              <div className="flex flex-wrap items-center gap-2">
                {showBatchConfirmBtn && (
                  <button
                    type="button"
                    disabled={batchSubmitting}
                    onClick={() => onBatchConfirm?.(pendingSubOrders)}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-[#1A3A2C] hover:bg-[#2A5C4A] rounded-lg shadow-xs transition flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#DEC47E]" />
                    <span>
                      {batchSubmitting
                        ? 'Đang duyệt...'
                        : `Duyệt tất cả (${pendingSubOrders.length} đơn)`}
                    </span>
                  </button>
                )}

                {showConfirmBtn && (
                  <button
                    type="button"
                    disabled={batchSubmitting}
                    onClick={() => onOpenConfirm?.(order)}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {isMergedGroup ? `Duyệt đơn #${activeSubIndex + 1}` : 'Xác nhận đơn'}
                    </span>
                  </button>
                )}

                {showRejectBtn && (
                  <button
                    type="button"
                    disabled={batchSubmitting}
                    onClick={() => onOpenReject?.(order)}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs transition flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                  >
                    <AlertOctagon className="w-3.5 h-3.5" />
                    <span>Từ chối</span>
                  </button>
                )}

                {showBatchTransferBtn && (
                  <button
                    type="button"
                    disabled={batchSubmitting}
                    onClick={() => onBatchTransfer?.(confirmedSubOrders)}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {batchSubmitting
                        ? 'Đang chuyển...'
                        : `Chuyển Vendor tất cả (${confirmedSubOrders.length} đơn)`}
                    </span>
                  </button>
                )}

                {showTransferBtn && (
                  <button
                    type="button"
                    disabled={batchSubmitting}
                    onClick={() => onOpenTransfer?.(order)}
                    className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] rounded-lg shadow-xs transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5 text-[#DEC47E]" />
                    <span>
                      {isMergedGroup
                        ? `Chuyển Vendor đơn #${activeSubIndex + 1}`
                        : 'Chuyển đơn cho Vendor'}
                    </span>
                  </button>
                )}

                {showExceptionBtn && (
                  <button
                    type="button"
                    disabled={batchSubmitting}
                    onClick={() => onOpenException?.(order)}
                    className="px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/15 hover:bg-amber-200 dark:hover:bg-amber-500/25 rounded-lg border border-amber-300 dark:border-amber-500/35 transition flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Báo sự cố</span>
                  </button>
                )}
              </div>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400 italic">
                Chế độ tra cứu thông tin theo trạng thái &amp; phân quyền bộ phận
              </span>
            )}
          </div>

          {/* Pending Cancel / Refund Request Banner for Coordinator */}
          {order.refundRequest?.status === 'pending' && (
            <div className="p-4 rounded-xl border-2 border-amber-300 dark:border-amber-500/50 bg-amber-50/80 dark:bg-amber-950/30 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    {order.refundRequest.type === 'cancel_refund'
                      ? 'Khách hàng yêu cầu HỦY ĐƠN & HOÀN TIỀN (Đơn đã thanh toán trước)'
                      : 'Khách hàng yêu cầu HOÀN TIỀN (Đơn đã giao thành công)'}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200">
                    Lý do: <span className="font-semibold">{order.refundRequest.reason || 'Không có ghi chú'}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isRejectingRefund ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Nhập lý do từ chối..."
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-rose-300 dark:border-rose-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 min-w-[200px] outline-none"
                      />
                      <button
                        type="button"
                        disabled={decidingRefund}
                        onClick={() => handleRefundDecision('reject', rejectReason)}
                        className="px-3 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition disabled:opacity-60 cursor-pointer"
                      >
                        {decidingRefund ? 'Đang gửi...' : 'Xác nhận từ chối'}
                      </button>
                      <button
                        type="button"
                        disabled={decidingRefund}
                        onClick={() => setIsRejectingRefund(false)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={decidingRefund}
                        onClick={() => handleRefundDecision('approve')}
                        className="px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition disabled:opacity-60 cursor-pointer"
                      >
                        {decidingRefund ? 'Đang xử lý...' : 'Chấp nhận & Hoàn tiền'}
                      </button>
                      <button
                        type="button"
                        disabled={decidingRefund}
                        onClick={() => setIsRejectingRefund(true)}
                        className="px-3.5 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-300 dark:border-rose-500/40 rounded-lg transition disabled:opacity-60 cursor-pointer"
                      >
                        Từ chối
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1713] space-y-2">
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-800 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
                <User className="w-4 h-4 text-[#2A5C4A] dark:text-[#DEC47E]" />
                <span>Thông tin người nhận</span>
              </div>
              <div className="text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
                <p>
                  <span className="text-slate-400">Họ và tên:</span>{' '}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {order.receiverName}
                  </span>
                </p>
                <p className="flex items-center space-x-1.5">
                  <span className="text-slate-400">Số điện thoại:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {order.receiverPhone}
                  </span>
                </p>
                <p className="flex items-start space-x-1.5">
                  <span className="text-slate-400 shrink-0">Địa chỉ giao:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {order.shippingAddress}
                  </span>
                </p>
                {order.notes && (
                  <p className="bg-slate-50 dark:bg-slate-800/60 p-2 rounded-lg text-slate-600 dark:text-slate-300 italic border border-slate-100 dark:border-slate-700">
                    Ghi chú khách: &ldquo;{order.notes}&rdquo;
                  </p>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1713] space-y-2">
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-800 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
                <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Thanh toán &amp; Đơn vị phụ trách</span>
              </div>
              <div className="text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
                <p>
                  <span className="text-slate-400">Hình thức:</span>{' '}
                  <span className="font-semibold uppercase font-mono text-slate-900 dark:text-white">
                    {order.paymentMethod === 'cod'
                      ? 'Thanh toán khi nhận hàng (COD)'
                      : 'Chuyển khoản / Trực tuyến'}
                  </span>
                </p>
                <p>
                  <span className="text-slate-400">Trạng thái thanh toán:</span>{' '}
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      order.paymentStatus === 'paid'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : order.paymentStatus === 'refunded'
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                          : order.paymentStatus === 'cancelled' || order.paymentStatus === 'failed'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                    }`}
                  >
                    {order.paymentStatus === 'paid'
                      ? 'Đã thanh toán'
                      : order.paymentStatus === 'refunded'
                        ? 'Đã hoàn tiền'
                        : order.paymentStatus === 'cancelled'
                          ? 'Đã hủy thanh toán'
                          : order.paymentStatus === 'failed'
                            ? 'Thanh toán thất bại'
                            : 'Chờ thu tiền'}
                  </span>
                </p>
                {order.orderVendors?.length > 0 ? (
                  <div className="mt-2 space-y-1.5">
                    {order.orderVendors.map((v) => (
                      <div
                        key={v.id}
                        className="p-2 bg-[#EEF5F1]/70 dark:bg-[#1A3A2C]/30 border border-[#B9D6C6] dark:border-[#2A5C4A]/60 rounded-lg"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="font-bold text-[#1A3A2C] dark:text-white flex items-center space-x-1 min-w-0">
                            <Store className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#DEC47E] shrink-0" />
                            <span className="truncate">{v.name}</span>
                          </p>
                          <span
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-[#0F1713] text-[#1A3A2C] dark:text-[#DEC47E] border border-[#B9D6C6] dark:border-[#2A5C4A] font-semibold max-w-full truncate"
                            title={v.email || v.code}
                          >
                            {v.email || v.code}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-[#A3B8AE] mt-0.5">
                          Kho: {v.region} • Hotline: {v.phone}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : order.assignedVendor ? (
                  <div className="mt-2 p-2 bg-[#EEF5F1]/70 dark:bg-[#1A3A2C]/30 border border-[#B9D6C6] dark:border-[#2A5C4A]/60 rounded-lg">
                    <p className="font-bold text-[#1A3A2C] dark:text-white flex items-center space-x-1">
                      <Store className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#DEC47E]" />
                      <span>{order.assignedVendor.name}</span>
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-[#A3B8AE] mt-0.5">
                      Trạng thái kho: {order.assignedVendor.vendorStatus}
                    </p>
                  </div>
                ) : (
                  <p className="text-slate-400 italic">
                    Chưa chỉ định Vendor (Đang chờ điều phối)
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1713]">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-800 dark:text-white">
                <UserCheck className="w-4 h-4 text-[#2A5C4A] dark:text-[#DEC47E]" />
                <span>Nhân sự phụ trách đơn hàng theo 3 ban nghiệp vụ MIVA</span>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 ${
                order.exceptionEmployee || order.exception ? 'md:grid-cols-3' : 'md:grid-cols-2'
              } gap-3 mt-3`}
            >
              <div className="bg-slate-50/70 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200/80 dark:border-slate-700/70">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#1A3A2C] dark:text-[#DEC47E] bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 px-2 py-0.5 rounded border border-[#B9D6C6] dark:border-[#2A5C4A]">
                  1. Ban Điều phối &amp; Vendor
                </span>
                {order.handlingEmployee ? (
                  <div className="flex items-center space-x-3 mt-2">
                    <div className="w-9 h-9 rounded-full bg-[#1A3A2C] text-[#DEC47E] flex items-center justify-center font-bold text-sm shrink-0">
                      {order.handlingEmployee.fullName?.slice(0, 1) || 'H'}
                    </div>
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold text-slate-800 dark:text-white">
                          {order.handlingEmployee.fullName}
                        </span>
                        <span className="text-[10px] font-mono font-semibold text-[#8C6B1F] dark:text-[#DEC47E] bg-[#FBF7EC] dark:bg-[#C9A84C]/15 px-1 py-0.2 rounded border border-[#E6D39A] dark:border-[#C9A84C]/35">
                          {order.handlingEmployee.employeeCode}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        <strong className="text-slate-800 dark:text-slate-300 font-semibold">
                          {order.handlingEmployee.department}
                        </strong>
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 italic mt-2">
                    Chờ chuyên viên điều phối tiếp nhận
                  </p>
                )}
              </div>

              <div className="bg-slate-50/70 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200/80 dark:border-slate-700/70">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-500/30">
                  2. Bưu tá Giao hàng
                </span>
                {order.assignedCarrier ? (
                  <div className="flex items-center space-x-3 mt-2">
                    <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-sm shrink-0">
                      {order.assignedCarrier.fullName?.slice(0, 1) || 'S'}
                    </div>
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold text-slate-800 dark:text-white">
                          {order.assignedCarrier.fullName}
                        </span>
                        <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-1 py-0.2 rounded border border-emerald-100 dark:border-emerald-500/30">
                          {order.assignedCarrier.employeeCode}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        <strong className="text-slate-800 dark:text-slate-300 font-semibold">
                          {order.assignedCarrier.department || 'Phòng Vận chuyển & Giao nhận'}
                        </strong>
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 italic mt-2">
                    Chờ hệ thống phân công bưu tá
                  </p>
                )}
              </div>

              {(order.exceptionEmployee || order.exception) && (
                <div className="bg-rose-50/60 dark:bg-rose-500/10 p-3 rounded-xl border border-rose-200 dark:border-rose-500/30">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-100/70 dark:bg-rose-500/20 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-500/30">
                    3. Ban Xử lý Sự cố &amp; Ngoại lệ
                  </span>
                  {order.exceptionEmployee ? (
                    <div className="flex items-center space-x-3 mt-2">
                      <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-500/25 text-rose-700 dark:text-rose-300 flex items-center justify-center font-bold text-sm shrink-0">
                        {order.exceptionEmployee.fullName?.slice(0, 1) || 'E'}
                      </div>
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <span className="text-xs font-bold text-slate-800 dark:text-white">
                            {order.exceptionEmployee.fullName}
                          </span>
                          <span className="text-[10px] font-mono font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 px-1 py-0.2 rounded border border-rose-200 dark:border-rose-500/30">
                            {order.exceptionEmployee.employeeCode}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          <strong className="text-slate-800 dark:text-slate-300 font-semibold">
                            {order.exceptionEmployee.department}
                          </strong>
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-rose-600 dark:text-rose-300 font-medium mt-2">
                      Đơn có phát sinh sự cố • Đang chuyển giao Ban Xử lý Sự cố
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center space-x-2 text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider mb-3">
              <History className="w-4 h-4 text-[#2A5C4A] dark:text-[#DEC47E]" />
              <span>Lịch sử trạng thái &amp; Kiểm toán</span>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-[#0F1713] space-y-4">
              {order.statusHistory?.map((hist, idx) => (
                <div key={hist.id || idx} className="flex items-start space-x-3 text-xs relative">
                  {idx < order.statusHistory.length - 1 && (
                    <div className="absolute left-2.5 top-5 bottom-0 w-0.5 bg-slate-200 dark:bg-slate-700" />
                  )}
                  <div className="w-5 h-5 rounded-full bg-[#1A3A2C] dark:bg-[#2A5C4A] text-[#DEC47E] flex items-center justify-center text-[10px] font-bold shrink-0 z-10">
                    {idx + 1}
                  </div>
                  <div className="flex-1 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 border border-slate-100 dark:border-slate-700/70">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                      <div className="flex items-center space-x-2">
                        <span
                          className={`px-2 py-0.5 text-[10px] rounded-full font-bold border ${getActorBadge(
                            hist.actorRole,
                          )}`}
                        >
                          {hist.actorRole || 'Hệ thống'}
                        </span>
                        <span className="font-bold text-slate-800 dark:text-white">
                          {hist.actorName || hist.clientId || 'Hệ thống'}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(hist.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      <span>Trạng thái:</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300 uppercase font-mono">
                        {hist.fromStatus || 'Khởi tạo'}
                      </span>
                      <span>→</span>
                      <span className="font-bold text-[#1A3A2C] dark:text-[#DEC47E] uppercase font-mono">
                        {hist.toStatus}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 text-xs italic bg-white dark:bg-[#0F1713] p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      &ldquo;{hist.note || 'Không có ghi chú thêm'}&rdquo;
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          </div>
        </div>

      {!inline && onClose && (
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition shadow-2xs cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}
    </div>
  );

  if (inline) return panelContent;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      {panelContent}
    </div>
  );
};
