import { ShieldAlert, X } from 'lucide-react';
import { formatShortOrderCode } from '../../../utils/orderFormat';

const PRIORITY_OPTIONS = [
  {
    id: 'medium',
    label: 'Trung bình',
    color: 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300',
  },
  {
    id: 'high',
    label: 'Cao (High)',
    color: 'border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-300',
  },
  {
    id: 'critical',
    label: 'Khẩn cấp',
    color: 'border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300',
  },
];

export default function ShipmentEscalateModal({
  shipment,
  reason,
  onChangeReason,
  priority,
  onChangePriority,
  note,
  onChangeNote,
  escalating,
  onClose,
  onSubmit,
}) {
  if (!shipment) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#131B17] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-5 h-5" />
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Báo cáo Sự cố &amp; Chuyển tiếp Admin
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-200">
          <p className="font-semibold">
            Kiện hàng: {shipment.trackingNumber || shipment.id}
          </p>
          <p
            className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5"
            title={shipment.order?.orderCode || shipment.orderId}
          >
            Đơn hàng gốc: #
            {formatShortOrderCode(shipment.order?.orderCode || shipment.orderId)}
          </p>
          <p className="text-[11px] text-amber-600 dark:text-amber-300/90 mt-1">
            * Báo cáo này sẽ được chuyển trực tiếp vào hồ sơ đơn hàng để Admin phê duyệt hủy đơn,
            tự động hoàn kho và hoàn trả tiền cho khách hàng.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Lý do sự cố:
            </label>
            <select
              value={reason}
              onChange={(e) => onChangeReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              <option value="Khách từ chối nhận / Bom hàng">
                1. Khách từ chối nhận / Bom hàng
              </option>
              <option value="Không liên lạc được người nhận (gọi quá 3 lần)">
                2. Không liên lạc được người nhận (gọi quá 3 lần)
              </option>
              <option value="Hàng hóa bị bể vỡ / hư hỏng trong luân chuyển">
                3. Hàng hóa bị bể vỡ / hư hỏng trong luân chuyển
              </option>
              <option value="Địa chỉ nhận hàng không tồn tại">
                4. Địa chỉ nhận hàng không tồn tại
              </option>
              <option value="Khách hẹn lại quá số lần quy định">
                5. Khách hẹn lại quá số lần quy định
              </option>
              <option value="Khác (Sự cố vận hành)">6. Khác (Sự cố vận hành)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Mức độ ưu tiên:
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITY_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChangePriority(p.id)}
                  className={`py-1.5 text-xs font-semibold rounded-xl border transition cursor-pointer ${
                    priority === p.id
                      ? 'bg-rose-50 dark:bg-rose-500/20 border-rose-600 text-rose-700 dark:text-rose-300 ring-1 ring-rose-600 font-bold'
                      : p.color
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Chi tiết biên bản sự cố:
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder="Mô tả cụ thể diễn biến giao hàng thất bại để Admin đối soát..."
              required
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-semibold transition"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={escalating}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold shadow-xs transition cursor-pointer"
            >
              {escalating ? 'Đang gửi...' : 'Gửi báo cáo lên Admin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
