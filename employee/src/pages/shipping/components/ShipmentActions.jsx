import { Truck, Clock, ShieldAlert } from 'lucide-react';
import { isShipmentVendorReady } from './shipmentStatus';

// Nhóm nút thao tác theo đúng quy trình giao nhận của bưu tá cho vận đơn đang chọn
export default function ShipmentActions({ shipment: s, onOpenUpdate, onOpenEscalate }) {
  if (!s) return null;
  const isVendorReady = isShipmentVendorReady(s);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {(s.status === 'pending' || s.status === 'assigned') &&
        (isVendorReady ? (
          <button
            type="button"
            onClick={() => onOpenUpdate(s, 'picking_up')}
            className="px-3 py-1.5 bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-[#DEC47E]" />
            Tiếp nhận &amp; Bắt đầu lấy hàng (Vendor)
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-2.5 py-1 rounded-lg flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 animate-pulse" />
              Chờ Vendor xác nhận đóng gói
            </span>
            <button
              type="button"
              disabled
              className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-medium rounded-xl cursor-not-allowed border border-slate-200 dark:border-slate-700"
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
          className="px-3 py-1.5 bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
        >
          Nhập kho Hub &amp; Luân chuyển
        </button>
      )}

      {s.status === 'in_transit' && (
        <button
          type="button"
          onClick={() => onOpenUpdate(s, 'out_for_delivery')}
          className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
        >
          Xuất kho giao cho khách
        </button>
      )}

      {s.status === 'out_for_delivery' && (
        <button
          type="button"
          onClick={() => onOpenUpdate(s, 'delivered')}
          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
        >
          Xác nhận giao thành công
        </button>
      )}

      {s.status !== 'delivered' && s.status !== 'failed' && s.status !== 'returned' && (
        <button
          type="button"
          onClick={() => onOpenUpdate(s, 'failed')}
          className="px-3 py-1.5 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold rounded-xl transition cursor-pointer"
        >
          Báo sự cố giao
        </button>
      )}

      {s.status === 'failed' && (
        <button
          type="button"
          onClick={() => onOpenUpdate(s, 'returned')}
          className="px-3 py-1.5 bg-slate-700 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
        >
          Hoàn hàng về kho
        </button>
      )}

      {(s.status === 'failed' || s.status === 'returned') && (
        <button
          type="button"
          onClick={() => onOpenEscalate(s)}
          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center gap-1 cursor-pointer"
          title="Báo cáo sự cố và chuyển tiếp lên Admin phê duyệt hủy đơn"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          Báo sự cố &amp; Chuyển tiếp Admin
        </button>
      )}

      {s.status === 'delivered' && (
        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          Vận đơn đã hoàn tất — không cần thao tác thêm.
        </span>
      )}
    </div>
  );
}
