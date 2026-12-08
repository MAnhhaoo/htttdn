import { Modal } from '@shared/components/ui';

export const SHIPMENT_NEXT_STATUS_MAP = {
  pending: ['picking_up', 'failed', 'returned'],
  assigned: ['picking_up', 'in_transit', 'failed', 'returned'],
  picking_up: ['in_transit', 'out_for_delivery', 'failed', 'returned'],
  in_transit: ['out_for_delivery', 'delivered', 'failed', 'returned'],
  out_for_delivery: ['delivered', 'failed', 'returned'],
  failed: ['picking_up', 'out_for_delivery', 'returned'],
  delivered: [],
  returned: [],
};

const STATUS_OPTION_LABELS = {
  picking_up: 'Đang lấy hàng tại kho Vendor',
  in_transit: 'Đang luân chuyển qua Hub MIVA',
  out_for_delivery: 'Đang giao tới người nhận',
  delivered: 'Đã giao thành công (Tự động đối soát thu hộ nếu có)',
  failed: 'Giao thất bại / Báo sự cố',
  returned: 'Đã hoàn hàng về Hub / Kho',
};

export function getAllowedNextStatuses(currentStatus) {
  return SHIPMENT_NEXT_STATUS_MAP[currentStatus] || [];
}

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
  const allowedStatuses = shipment ? getAllowedNextStatuses(shipment.status) : [];
  const effectiveStatus = allowedStatuses.includes(nextStatus)
    ? nextStatus
    : allowedStatuses[0] || '';

  return (
    <Modal
      isOpen={Boolean(isOpen && shipment)}
      onClose={onClose}
      title={shipment ? `Cập nhật Trạng thái: ${shipment.trackingNumber}` : ''}
      maxWidth="max-w-md"
    >
      {shipment && (
        <form onSubmit={onSubmit} className="space-y-4 text-xs">
          {allowedStatuses.length === 0 ? (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              Vận đơn đã ở trạng thái kết thúc, không thể cập nhật thêm bước tiếp theo.
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="shipment-next-status"
                  className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Trạng thái mới:
                </label>
                <select
                  id="shipment-next-status"
                  value={effectiveStatus}
                  onChange={(e) => onChangeStatus(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]"
                >
                  {allowedStatuses.map((statusKey) => (
                    <option key={statusKey} value={statusKey}>
                      {STATUS_OPTION_LABELS[statusKey] || statusKey}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="shipment-location"
                  className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Vị trí hiện tại:
                </label>
                <input
                  id="shipment-location"
                  type="text"
                  value={locationText}
                  onChange={(e) => onChangeLocation(e.target.value)}
                  placeholder="VD: Hub phân loại Tân Bình, Kho Vendor..."
                  required
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]"
                />
              </div>

              <div>
                <label
                  htmlFor="shipment-description"
                  className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Mô tả chi tiết / Ghi chú:
                </label>
                <input
                  id="shipment-description"
                  type="text"
                  value={descriptionText}
                  onChange={(e) => onChangeDescription(e.target.value)}
                  placeholder="Ghi chú thêm nếu có..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]"
                />
              </div>

              {effectiveStatus === 'failed' && (
                <div>
                  <label
                    htmlFor="shipment-failed-reason"
                    className="block font-semibold text-rose-600 dark:text-rose-400 mb-1"
                  >
                    Lý do giao hàng không thành công:
                  </label>
                  <input
                    id="shipment-failed-reason"
                    type="text"
                    value={failedReason}
                    onChange={(e) => onChangeFailedReason(e.target.value)}
                    placeholder="VD: Người nhận không nghe máy 3 lần, hẹn lại..."
                    required
                    className="w-full px-3 py-2.5 rounded-xl border border-rose-300 dark:border-rose-500/50 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[40px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-semibold transition cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={updating || allowedStatuses.length === 0}
              className="px-4 py-2.5 min-h-[40px] bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white rounded-xl font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {updating ? 'Đang lưu...' : 'Xác nhận cập nhật'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
