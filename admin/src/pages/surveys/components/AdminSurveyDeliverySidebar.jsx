import { Calendar, Send } from 'lucide-react';

export default function AdminSurveyDeliverySidebar({
  targetType,
  triggerType,
  onTriggerTypeChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  submitting,
  onSubmitActivate,
  onSubmitDraft,
  onCancel,
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#1A3A2C] dark:text-[#C9A84C]" />
          3. Thiết lập gửi thông báo
        </h3>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Cơ chế kích hoạt
          </label>
          <select
            value={triggerType}
            onChange={(e) => onTriggerTypeChange(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100"
          >
            <option value="manual">Gửi thủ công ngay khi kích hoạt</option>
            {targetType === 'client' && (
              <>
                <option value="after_order_completed">
                  Tự động gửi khi đơn hàng hoàn thành
                </option>
                <option value="after_checkout">Tự động gửi sau khi đặt hàng</option>
              </>
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Ngày bắt đầu (tùy chọn)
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
            Hạn chót trả lời khảo sát
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="p-3 bg-[#EEF5F1] dark:bg-[#1A3A2C]/40 border border-[#2A5C4A]/20 rounded-xl text-xs text-[#1A3A2C] dark:text-[#C5D6CE]">
          Khi kích hoạt, hệ thống sẽ tự động tạo thông báo gửi tới biểu tượng{' '}
          <strong>Chuông Thông báo</strong> của từng đối tượng (
          {targetType === 'vendor' ? 'Tất cả Vendor' : 'Tất cả Khách hàng'}).
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <button
          type="button"
          onClick={onSubmitActivate}
          disabled={submitting}
          className="w-full py-3 bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Send className="w-4 h-4 text-[#C9A84C]" />
          {submitting ? 'Đang kích hoạt...' : 'Kích hoạt & Gửi thông báo ngay'}
        </button>

        <button
          type="button"
          onClick={onSubmitDraft}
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
