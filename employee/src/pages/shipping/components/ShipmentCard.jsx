import { Truck, CheckCircle2, Clock, User, ShieldAlert, Phone, Loader2 } from 'lucide-react';
import {
  formatShortOrderCode,
  formatVendorCode,
  isValidPhone,
  formatTelHref,
} from '../../../utils/orderFormat';

const STATUS_CONFIG = {
  pending: {
    label: 'Chờ tiếp nhận',
    badge:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  assigned: {
    label: 'Đã phân công',
    badge:
      'bg-[#EEF5F1] text-[#1A3A2C] border-[#B9D6C6] dark:bg-[#1A3A2C]/50 dark:text-[#8BBAA1] dark:border-[#2A5C4A]',
  },
  picking_up: {
    label: 'Đang lấy hàng',
    badge:
      'bg-[#FBF7EC] text-[#8C6B1F] border-[#E6D39A] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E] dark:border-[#C9A84C]/35',
  },
  in_transit: {
    label: 'Đang luân chuyển',
    badge:
      'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  },
  out_for_delivery: {
    label: 'Đang giao hàng',
    badge:
      'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
  },
  delivered: {
    label: 'Giao thành công',
    badge:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  failed: {
    label: 'Giao thất bại',
    badge:
      'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
  returned: {
    label: 'Đã hoàn hàng',
    badge:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export default function ShipmentCard({
  shipment: s,
  loadingDetail = false,
  onOpenDetail,
  onOpenUpdate,
  onOpenEscalate,
}) {
  const conf = STATUS_CONFIG[s.status] || {
    label: s.status,
    badge: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  };

  const isVendorReady =
    !s.order?.vendorId ||
    s.order.fulfillmentStatus === 'ready_for_pickup' ||
    s.order.fulfillmentStatus === 'shipping' ||
    s.order.fulfillmentStatus === 'delivered';

  return (
    <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 hover:border-[#2A5C4A]/50 dark:hover:border-[#C9A84C]/40 transition space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono font-bold text-sm text-[#1A3A2C] dark:text-[#DEC47E] bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 border border-[#B9D6C6]/60 dark:border-[#2A5C4A]/60 px-2.5 py-1 rounded-lg">
            {s.trackingNumber}
          </span>
          <span
            className="text-xs text-slate-500 dark:text-slate-400"
            title={s.order?.orderCode}
          >
            Đơn hàng:{' '}
            <span className="font-mono font-semibold text-slate-800 dark:text-white">
              #{formatShortOrderCode(s.order?.orderCode || s.orderId)}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${conf.badge}`}>
            {conf.label}
          </span>
          <button
            type="button"
            disabled={loadingDetail}
            onClick={() => onOpenDetail(s)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-[#1A3A2C] dark:hover:text-[#DEC47E] font-semibold px-3 py-2 min-h-[40px] rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition cursor-pointer disabled:opacity-60"
          >
            {loadingDetail && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Chi tiết &amp; Nhật ký</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        {/* Vendor / Pickup info */}
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            1. Điểm lấy hàng (Vendor)
          </p>
          <p className="font-semibold text-slate-800 dark:text-white flex items-center gap-1.5 flex-wrap">
            <span>{s.order?.vendor?.storeName || 'Kho Tổng Miva'}</span>
            {s.order?.vendor?.id && (
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FBF7EC] dark:bg-[#C9A84C]/15 text-[#8C6B1F] dark:text-[#DEC47E] border border-[#E6D39A] dark:border-[#C9A84C]/35">
                {formatVendorCode(s.order.vendor.id)}
              </span>
            )}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            {s.order?.vendor?.fullName || 'Nhà cung cấp đối tác'}
          </p>
          {s.order?.fulfillmentStatus && (
            <div className="pt-0.5">
              {s.order.fulfillmentStatus === 'ready_for_pickup' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  Đã đóng gói - Sẵn sàng bàn giao
                </span>
              )}
              {s.order.fulfillmentStatus === 'processing' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#1A3A2C] dark:text-[#8BBAA1] bg-[#EEF5F1] dark:bg-[#1A3A2C]/45 border border-[#B9D6C6] dark:border-[#2A5C4A] px-2 py-0.5 rounded-full">
                  <Clock className="w-3 h-3" />
                  Vendor đang đóng gói hàng
                </span>
              )}
              {s.order.fulfillmentStatus === 'confirmed' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-2 py-0.5 rounded-full">
                  <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  Vendor đã nhận đơn (Chờ đóng gói)
                </span>
              )}
              {s.order.fulfillmentStatus === 'pending' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full">
                  <Clock className="w-3 h-3 text-slate-500" />
                  Chờ Vendor tiếp nhận
                </span>
              )}
              {s.order.fulfillmentStatus === 'shipping' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-500/15 border border-teal-200 dark:border-teal-500/35 px-2 py-0.5 rounded-full">
                  <Truck className="w-3 h-3" />
                  Đã bàn giao bưu tá
                </span>
              )}
            </div>
          )}
        </div>

        {/* Customer / Delivery info */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            2. Người nhận &amp; Địa chỉ giao
          </p>
          <div className="font-semibold text-slate-800 dark:text-white flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{s.receiverName || 'Khách hàng'}</span>
            </span>
            {isValidPhone(s.receiverPhone) ? (
              <a
                href={formatTelHref(s.receiverPhone)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EEF5F1] dark:bg-[#1A3A2C]/60 text-[#1A3A2C] dark:text-[#DEC47E] border border-[#B9D6C6]/70 dark:border-[#2A5C4A] hover:underline font-mono text-xs"
              >
                <Phone className="w-3 h-3 shrink-0" />
                <span>{s.receiverPhone}</span>
              </a>
            ) : (
              <span className="text-slate-400 font-normal">Chưa cập nhật SĐT</span>
            )}
          </div>
          <p className="text-slate-600 dark:text-slate-300 break-words leading-relaxed">
            {s.shippingAddress || 'Chưa cập nhật địa chỉ'}
          </p>
        </div>

        {/* Assigned Carrier */}
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            3. Nhân viên phụ trách
          </p>
          {s.carrier ? (
            <div>
              <p className="font-semibold text-slate-800 dark:text-white">{s.carrier.fullName}</p>
              <p className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                {s.carrier.employeeCode} {s.carrier.phone ? `• ${s.carrier.phone}` : ''}
              </p>
            </div>
          ) : (
            <p className="text-amber-600 dark:text-amber-400 font-medium">Chưa có người tiếp nhận</p>
          )}
        </div>
      </div>

      {/* Workflow Actions */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] text-slate-400 flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" />
          <span>Sự kiện gần nhất: {s.events?.[0]?.description || 'Chưa có cập nhật'}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {(s.status === 'pending' || s.status === 'assigned') &&
            (isVendorReady ? (
              <button
                type="button"
                onClick={() => onOpenUpdate(s, 'picking_up')}
                className="px-3.5 py-2.5 min-h-[40px] bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5 text-[#DEC47E]" />
                Tiếp nhận &amp; Bắt đầu lấy hàng (Vendor)
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-2.5 py-1.5 rounded-lg flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 animate-pulse" />
                  Chờ Vendor xác nhận đóng gói
                </span>
                <button
                  type="button"
                  disabled
                  className="px-3.5 py-2.5 min-h-[40px] bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-medium rounded-xl cursor-not-allowed border border-slate-200 dark:border-slate-700"
                  title="Vendor chưa xác nhận đóng gói xong (Sẵn sàng bàn giao). Bưu tá chỉ có thể tiếp nhận sau khi Vendor hoàn tất."
                >
                  Chưa thể tiếp nhận
                </button>
              </div>
            ))}

          {s.status === 'picking_up' && (
            <button
              type="button"
              onClick={() => onOpenUpdate(s, 'in_transit')}
              className="px-3.5 py-2.5 min-h-[40px] bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
            >
              Nhập kho Hub &amp; Luân chuyển
            </button>
          )}

          {s.status === 'in_transit' && (
            <button
              type="button"
              onClick={() => onOpenUpdate(s, 'out_for_delivery')}
              className="px-3.5 py-2.5 min-h-[40px] bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
            >
              Xuất kho giao cho khách
            </button>
          )}

          {s.status === 'out_for_delivery' && (
            <button
              type="button"
              onClick={() => onOpenUpdate(s, 'delivered')}
              className="px-3.5 py-2.5 min-h-[40px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
            >
              Xác nhận giao thành công
            </button>
          )}

          {s.status !== 'delivered' && s.status !== 'failed' && s.status !== 'returned' && (
            <button
              type="button"
              onClick={() => onOpenUpdate(s, 'failed')}
              className="px-3.5 py-2.5 min-h-[40px] bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold rounded-xl transition cursor-pointer"
            >
              Báo sự cố giao
            </button>
          )}

          {s.status === 'failed' && (
            <button
              type="button"
              onClick={() => onOpenUpdate(s, 'returned')}
              className="px-3.5 py-2.5 min-h-[40px] bg-slate-700 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
            >
              Hoàn hàng về kho
            </button>
          )}

          {(s.status === 'failed' || s.status === 'returned') && (
            <button
              type="button"
              onClick={() => onOpenEscalate(s)}
              className="px-3.5 py-2.5 min-h-[40px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center gap-1 cursor-pointer"
              title="Báo cáo sự cố và chuyển tiếp lên Admin phê duyệt hủy đơn"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Báo sự cố &amp; Chuyển tiếp Admin
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
