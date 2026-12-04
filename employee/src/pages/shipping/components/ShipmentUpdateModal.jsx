import { X } from 'lucide-react';

export default function ShipmentUpdateModal({
  isOpen,
  shipment,
  nextStatus,
  onChangeStatus,
  locationText,
  onChangeLocation,
  descriptionText,
  onChangeDescription,
  failedReason,
  onChangeFailedReason,
  updating,
  onClose,
  onSubmit,
}) {
  if (!isOpen || !shipment) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#131B17] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-slate-900 dark:text-white text-base">
            Cập nhật Trạng thái Kiện hàng: {shipment.trackingNumber}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Trạng thái mới:
            </label>
            <select
              value={nextStatus}
              onChange={(e) => onChangeStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]"
            >
              <option value="picking_up">1. Đang lấy hàng tại kho Vendor (Picking up)</option>
              <option value="in_transit">2. Đang luân chuyển qua Hub MIVA (In transit)</option>
              <option value="out_for_delivery">
                3. Đang giao tới người nhận (Out for delivery)
              </option>
              <option value="delivered">
                4. Đã giao thành công (Delivered - Tự động quyết toán COD nếu có)
              </option>
              <option value="failed">5. Giao thất bại / Báo sự cố (Failed)</option>
              <option value="returned">6. Đã hoàn hàng về Hub/Kho (Returned)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Vị trí hiện tại:
            </label>
            <input
              type="text"
              value={locationText}
              onChange={(e) => onChangeLocation(e.target.value)}
              placeholder="VD: Hub phân loại Tân Bình, Kho Vendor..."
              required
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Mô tả chi tiết / Ghi chú:
            </label>
            <input
              type="text"
              value={descriptionText}
              onChange={(e) => onChangeDescription(e.target.value)}
              placeholder="Ghi chú thêm nếu có..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]"
            />
          </div>

          {nextStatus === 'failed' && (
            <div>
              <label className="block font-semibold text-rose-600 dark:text-rose-400 mb-1">
                Lý do giao hàng không thành công:
              </label>
              <input
                type="text"
                value={failedReason}
                onChange={(e) => onChangeFailedReason(e.target.value)}
                placeholder="VD: Người nhận không nghe máy 3 lần, hẹn lại..."
                required
                className="w-full px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-500/50 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-semibold transition"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={updating}
              className="px-4 py-2 bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white rounded-xl font-semibold shadow-xs transition cursor-pointer"
            >
              {updating ? 'Đang lưu...' : 'Xác nhận cập nhật'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
