import { Truck, User, Store, MapPin, ArrowUpRight, Phone, Clock } from 'lucide-react';
import { formatShortOrderCode, formatVendorCode } from '../../../utils/orderFormat';
import ShipmentActions from './ShipmentActions';
import {
  FULFILLMENT_STATUS_CONFIG,
  formatShipmentDateTime,
  getShipmentStatusConfig,
} from './shipmentStatus';

// Panel Sub: hiển thị chi tiết vận đơn đang chọn + hành trình + nút thao tác giao nhận
export default function ShipmentSubPanel({
  shipment: s,
  events = [],
  loadingEvents = false,
  onOpenDetail,
  onOpenUpdate,
  onOpenEscalate,
}) {
  if (!s) {
    return (
      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-10 text-center text-xs text-slate-400">
        <Truck className="w-9 h-9 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
        Chọn một vận đơn bên trái để xem chi tiết và thao tác giao nhận.
      </div>
    );
  }

  const conf = getShipmentStatusConfig(s.status);
  const fulfillment = s.order?.fulfillmentStatus
    ? FULFILLMENT_STATUS_CONFIG[s.order.fulfillmentStatus]
    : null;

  return (
    <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          <span className="font-mono font-bold text-sm text-[#1A3A2C] dark:text-[#DEC47E] truncate">
            {s.trackingNumber}
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${conf.badge}`}>
            {conf.label}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onOpenDetail(s)}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          title="Xem toàn bộ hành trình vận đơn"
        >
          Chi tiết
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 space-y-3.5 text-xs">
        {/* Order + pickup */}
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Store className="w-3.5 h-3.5" /> Điểm lấy hàng
            </p>
            <span className="font-mono text-[11px] text-slate-500" title={s.order?.orderCode}>
              Đơn #{formatShortOrderCode(s.order?.orderCode || s.orderId)}
            </span>
          </div>
          <p className="font-semibold text-slate-800 dark:text-white flex items-center gap-1.5 flex-wrap">
            <span>{s.order?.vendor?.storeName || 'Kho Tổng Miva'}</span>
            {s.order?.vendor?.id && (
              <span
                className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FBF7EC] dark:bg-[#C9A84C]/15 text-[#8C6B1F] dark:text-[#DEC47E] border border-[#E6D39A] dark:border-[#C9A84C]/35"
                title={s.order.vendor.email || formatVendorCode(s.order.vendor.id)}
              >
                {s.order.vendor.email || formatVendorCode(s.order.vendor.id)}
              </span>
            )}
          </p>
          {fulfillment && (
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${fulfillment.badge}`}
            >
              <Clock className="w-3 h-3" />
              {fulfillment.label}
            </span>
          )}
        </div>

        {/* Receiver */}
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <User className="w-3.5 h-3.5" /> Người nhận
          </p>
          <p className="font-semibold text-slate-800 dark:text-white">{s.receiverName || 'Khách hàng'}</p>
          {s.receiverPhone && (
            <p className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Phone className="w-3 h-3" /> {s.receiverPhone}
            </p>
          )}
          <p className="text-slate-500 dark:text-slate-400 flex items-start gap-1">
            <MapPin className="w-3 h-3 mt-0.5 shrink-0" />
            <span>{s.shippingAddress || '—'}</span>
          </p>
        </div>

        {/* Carrier */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
          <span className="text-slate-500 dark:text-slate-400">Bưu tá phụ trách</span>
          {s.carrier ? (
            <span className="font-semibold text-slate-800 dark:text-white text-right">
              {s.carrier.fullName}
              <span className="ml-1 font-mono text-[10px] text-slate-400">{s.carrier.employeeCode}</span>
            </span>
          ) : (
            <span className="font-medium text-amber-600 dark:text-amber-400">Chưa có người tiếp nhận</span>
          )}
        </div>

        {/* Timeline */}
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Hành trình gần đây
          </p>
          {loadingEvents && events.length === 0 ? (
            <p className="text-slate-400">Đang tải hành trình...</p>
          ) : events.length === 0 ? (
            <p className="text-slate-400">Chưa có cập nhật hành trình.</p>
          ) : (
            <ol className="relative pl-5 space-y-2.5 max-h-56 overflow-y-auto before:absolute before:left-1.5 before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-200 dark:before:bg-slate-700">
              {events.slice(0, 6).map((ev, idx) => (
                <li key={ev.id || idx} className="relative">
                  <span
                    className={`absolute -left-[18px] top-1 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-[#131B17] ${
                      idx === 0 ? 'bg-[#1A3A2C] dark:bg-[#C9A84C]' : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  />
                  <p className={`font-medium ${idx === 0 ? 'text-slate-800 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                    {ev.description}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {formatShipmentDateTime(ev.createdAt)}
                    {ev.location ? ` • ${ev.location}` : ''}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30">
        <ShipmentActions shipment={s} onOpenUpdate={onOpenUpdate} onOpenEscalate={onOpenEscalate} />
      </div>
    </div>
  );
}
