import { UserCheck, Sparkles, Shuffle, Loader2, X } from 'lucide-react';

export default function OrderAssignStaffModal({
  isOpen,
  onClose,
  order,
  fullOrderCode,
  shortOrderCode,
  assignMode,
  targetShipment,
  isMergedGroup,
  subOrdersCount,
  selectedSubIndex,
  assigning,
  loadingEmployees,
  selectedEmpId,
  onSelectEmpId,
  assignNote,
  onAssignNoteChange,
  handlingEmployees,
  shippingEmployees,
  exceptionEmployees,
  otherEmployees,
  onAutoAssign,
  onManualAssign,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-blue-600" />
            Phân công / Chỉnh lại Nhân viên Phụ trách
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-xl p-3 text-xs text-blue-800 dark:text-blue-300 space-y-1">
          <p className="font-semibold" title={fullOrderCode}>
            {assignMode === 'shipment' && targetShipment
              ? `Kiện hàng: ${targetShipment.trackingNumber || `SP-${targetShipment.id.slice(0, 8)}`} (Đơn #${shortOrderCode})`
              : `Mã đơn: #${shortOrderCode}`}
          </p>
          <p className="text-[11px] text-blue-600 dark:text-blue-400">
            Người nhận: {order.receiverName || order.client?.fullName} • {order.receiverPhone || ''}
          </p>
          {isMergedGroup && (
            <p className="text-[11px] text-indigo-700 dark:text-indigo-300 font-medium">
              * Lưu ý: Ban Điều phối &amp; Vendor sẽ áp dụng chung cho cả {subOrdersCount} đơn con; Bưu tá áp dụng riêng cho từng kiện / Đơn #{selectedSubIndex + 1}.
            </p>
          )}
        </div>

        {/* Quick Random Assign according to Department */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Phân công ngẫu nhiên theo đúng phòng ban:
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onAutoAssign('handling')}
              disabled={assigning}
              className="px-2.5 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-indigo-200 dark:border-indigo-800 transition"
              title="Chọn ngẫu nhiên 1 nhân viên thuộc Ban Điều phối & Vendor"
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              Random Ban Điều phối
            </button>
            <button
              type="button"
              onClick={() => onAutoAssign('shipping')}
              disabled={assigning}
              className="px-2.5 py-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-blue-200 dark:border-blue-800 transition"
              title="Chọn ngẫu nhiên 1 bưu tá thuộc Ban Vận chuyển & Giao nhận"
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              Random Ban Vận chuyển
            </button>
            <button
              type="button"
              onClick={() => onAutoAssign('exception')}
              disabled={assigning}
              className="px-2.5 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-amber-200 dark:border-amber-800 transition"
              title="Chọn ngẫu nhiên 1 chuyên viên thuộc Ban Xử lý Sự cố"
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              Random Ban Sự cố
            </button>
            <button
              type="button"
              onClick={() => onAutoAssign()}
              disabled={assigning}
              className="px-2.5 py-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-emerald-200 dark:border-emerald-800 transition"
              title="Hệ thống tự động chọn ngẫu nhiên đúng phòng ban theo trạng thái đơn"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
              Tự động theo trạng thái
            </button>
          </div>
        </div>

        <div className="relative flex py-1 items-center">
          <div className="grow border-t border-slate-200 dark:border-slate-800"></div>
          <span className="shrink mx-2 text-[11px] text-slate-400 font-medium">hoặc Admin tự chọn nhân viên</span>
          <div className="grow border-t border-slate-200 dark:border-slate-800"></div>
        </div>

        <form onSubmit={onManualAssign} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Chọn nhân viên theo đúng phòng ban:
            </label>
            {loadingEmployees ? (
              <div className="py-4 text-center text-slate-400 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                Đang tải danh sách nhân viên thực tế...
              </div>
            ) : (
              <select
                value={selectedEmpId}
                onChange={(e) => onSelectEmpId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium focus:ring-2 focus:ring-blue-500 text-xs"
              >
                <option value="">-- Chọn nhân viên phụ trách --</option>

                {(assignMode === 'all' || assignMode === 'handling') && handlingEmployees.length > 0 && (
                  <optgroup label={`📋 BỘ PHẬN ĐIỀU PHỐI & LIÊN KẾT VENDOR (${handlingEmployees.length})`}>
                    {handlingEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.employeeCode}) {emp.phone ? `• [${emp.phone}]` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}

                {(assignMode === 'all' || assignMode === 'shipping' || assignMode === 'shipment') && shippingEmployees.length > 0 && (
                  <optgroup label={`🚚 PHÒNG VẬN CHUYỂN & GIAO NHẬN (${shippingEmployees.length})`}>
                    {shippingEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.employeeCode}) {emp.phone ? `• [${emp.phone}]` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}

                {assignMode === 'all' && exceptionEmployees.length > 0 && (
                  <optgroup label={`🛡️ BỘ PHẬN XỬ LÝ SỰ CỐ & NGOẠI LỆ ĐƠN (${exceptionEmployees.length})`}>
                    {exceptionEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.employeeCode}) {emp.phone ? `• [${emp.phone}]` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}

                {assignMode === 'all' && otherEmployees.length > 0 && (
                  <optgroup label={`🏢 CÁC NHÂN VIÊN KHÁC (${otherEmployees.length})`}>
                    {otherEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.employeeCode}) - {emp.department}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            )}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Ghi chú điều phối của Admin (Lưu vào lịch sử đơn):
            </label>
            <textarea
              rows={2}
              value={assignNote}
              onChange={(e) => onAssignNoteChange(e.target.value)}
              placeholder="VD: Admin chỉ định nhân viên xử lý tiếp nhận / đổi bưu tá theo khu vực..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-semibold transition"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={assigning || !selectedEmpId}
              className="px-4 py-2 bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white rounded-xl font-semibold shadow-xs transition"
            >
              {assigning ? 'Đang lưu...' : 'Xác nhận phân công'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
