import { Calendar, Send } from 'lucide-react';

export default function VendorSurveyScheduleSidebar({
  triggerType,
  onTriggerTypeChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  submitting,
  onActivate,
  onSaveDraft,
  onCancel,
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          3. Thiết lập gửi &amp; Thời hạn
        </h3>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Cơ chế kích hoạt thông báo
          </label>
          <select
            value={triggerType}
            onChange={(e) => onTriggerTypeChange(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100"
          >
            <option value="manual">Gửi thủ công ngay khi kích hoạt</option>
            <option value="after_order_completed">Tự động gửi khi đơn hàng Hoàn tất</option>
            <option value="after_checkout">Tự động gửi sau khi Đặt hàng</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Ngày bắt đầu
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Hạn trả lời khảo sát (Ngày kết thúc)
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <button
          type="button"
          onClick={onActivate}
          disabled={submitting}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          {submitting ? 'Đang kích hoạt...' : 'Kích hoạt & Gửi thông báo ngay'}
        </button>

        <button
          type="button"
          onClick={onSaveDraft}
          disabled={submitting}
          className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-semibold text-xs transition-colors"
        >
          Lưu thành bản nháp
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="w-full py-2 text-slate-500 hover:text-slate-700 dark:text-slate-400 text-xs font-medium"
        >
          Hủy bỏ
        </button>
      </div>
    </div>
  );
}
