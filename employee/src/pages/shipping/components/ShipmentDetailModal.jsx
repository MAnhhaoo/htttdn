import { MapPin, X } from 'lucide-react';
import { formatShortOrderCode, formatVendorCode } from '../../../utils/orderFormat';

export default function ShipmentDetailModal({ isOpen, shipment, onClose }) {
  if (!isOpen || !shipment) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#131B17] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-xl space-y-4 max-h-[85vh] overflow-y-auto custom-scrollbar">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-slate-900 dark:text-white text-base">
            Hành trình Vận đơn: {shipment.trackingNumber}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700/70 p-3.5 rounded-xl text-xs">
          <div>
            <p className="text-slate-400 font-semibold uppercase text-[10px]">
              Đơn hàng &amp; Vendor
            </p>
            <p
              className="font-mono font-semibold text-[#1A3A2C] dark:text-[#DEC47E] mt-0.5"
              title={shipment.order?.orderCode}
            >
              #{formatShortOrderCode(shipment.order?.orderCode || shipment.orderId)}
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              {shipment.order?.vendor?.storeName || 'Miva Direct'}
              {shipment.order?.vendor?.id
                ? ` (${shipment.order.vendor.email || formatVendorCode(shipment.order.vendor.id)})`
                : ''}
            </p>
          </div>
          <div>
            <p className="text-slate-400 font-semibold uppercase text-[10px]">
              Người nhận &amp; Địa chỉ
            </p>
            <p className="font-semibold text-slate-800 dark:text-white mt-0.5">
              {shipment.receiverName} ({shipment.receiverPhone})
            </p>
            <p
              className="text-slate-500 dark:text-slate-400 truncate"
              title={shipment.shippingAddress}
            >
              {shipment.shippingAddress}
            </p>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
            Lịch sử các mốc sự kiện ({shipment.events?.length || 0})
          </h4>
          <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700">
            {shipment.events?.map((ev, idx) => (
              <div key={ev.id || idx} className="relative">
                <div className="absolute -left-6 top-1 w-3 h-3 rounded-full bg-[#1A3A2C] dark:bg-[#C9A84C] ring-4 ring-white dark:ring-[#131B17]" />
                <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-700/70 text-xs">
                  <div className="flex flex-wrap justify-between items-center gap-1 mb-1">
                    <span className="font-semibold text-slate-800 dark:text-white">
                      {ev.description}
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {new Date(ev.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <MapPin className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#DEC47E]" />
                    <span>{ev.location || 'Hub MIVA'}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
