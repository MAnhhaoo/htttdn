import { Loader2, MapPin, Phone } from 'lucide-react';
import { Modal } from '@shared/components/ui';
import {
  formatShortOrderCode,
  formatVendorCode,
  isValidPhone,
  formatTelHref,
} from '../../../utils/orderFormat';

export default function ShipmentDetailModal({ isOpen, shipment, loading = false, onClose }) {
  return (
    <Modal
      isOpen={Boolean(isOpen && shipment)}
      onClose={onClose}
      title={shipment ? `Hành trình Vận đơn: ${shipment.trackingNumber}` : ''}
      maxWidth="max-w-2xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2.5 min-h-[40px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition cursor-pointer"
        >
          Đóng
        </button>
      }
    >
      {shipment && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700/70 p-3.5 rounded-xl text-xs">
            <div className="space-y-1">
              <p className="text-slate-400 font-semibold uppercase text-[10px]">
                Đơn hàng &amp; Vendor
              </p>
              <p
                className="font-mono font-semibold text-[#1A3A2C] dark:text-[#DEC47E]"
                title={shipment.order?.orderCode}
              >
                #{formatShortOrderCode(shipment.order?.orderCode || shipment.orderId)}
              </p>
              <p className="text-slate-600 dark:text-slate-300 break-words">
                {shipment.order?.vendor?.storeName || 'Kho Tổng MIVA'}
                {shipment.order?.vendor?.id
                  ? ` (${formatVendorCode(shipment.order.vendor.id)})`
                  : ''}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-slate-400 font-semibold uppercase text-[10px]">
                Người nhận &amp; Địa chỉ
              </p>
              <div className="font-semibold text-slate-800 dark:text-white flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>{shipment.receiverName || 'Khách hàng'}</span>
                {isValidPhone(shipment.receiverPhone) ? (
                  <a
                    href={formatTelHref(shipment.receiverPhone)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EEF5F1] dark:bg-[#1A3A2C]/60 text-[#1A3A2C] dark:text-[#DEC47E] border border-[#B9D6C6]/70 dark:border-[#2A5C4A] hover:underline font-mono text-xs"
                  >
                    <Phone className="w-3 h-3 shrink-0" />
                    <span>{shipment.receiverPhone}</span>
                  </a>
                ) : (
                  <span className="text-slate-400 font-normal">(Chưa cập nhật SĐT)</span>
                )}
              </div>
              <p className="text-slate-600 dark:text-slate-300 break-words leading-relaxed">
                {shipment.shippingAddress || 'Chưa cập nhật địa chỉ'}
              </p>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
              Lịch sử các mốc sự kiện ({shipment.events?.length || 0})
            </h4>
            {loading ? (
              <div className="py-10 flex flex-col items-center justify-center text-xs text-slate-400 gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-[#1A3A2C] dark:text-[#DEC47E]" />
                <span>Đang tải hành trình vận đơn...</span>
              </div>
            ) : !shipment.events?.length ? (
              <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800">
                Chưa có mốc sự kiện nào được ghi nhận.
              </div>
            ) : (
              <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700">
                {shipment.events.map((ev, idx) => (
                  <div key={ev.id || idx} className="relative">
                    <div className="absolute -left-6 top-1 w-3 h-3 rounded-full bg-[#1A3A2C] dark:bg-[#C9A84C] ring-4 ring-white dark:ring-slate-900" />
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-700/70 text-xs">
                      <div className="flex flex-wrap justify-between items-center gap-1 mb-1">
                        <span className="font-semibold text-slate-800 dark:text-white break-words">
                          {ev.description}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {new Date(ev.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <MapPin className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#DEC47E] shrink-0 mt-0.5" />
                        <span className="break-words">{ev.location || 'Hub MIVA'}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
