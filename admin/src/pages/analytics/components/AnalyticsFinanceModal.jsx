import { Check, HelpCircle, Sparkles } from 'lucide-react';
import { Button, Input, Modal } from '../../../components/ui';
import { formatVND } from '../../../utils/formatHelpers';

export default function AnalyticsFinanceModal({
  isOpen,
  onClose,
  tempFee,
  onTempFeeChange,
  tempRate,
  onTempRateChange,
  configSuccessMsg,
  onResetDefault,
  onSaveConfig,
  summary,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cấu hình Doanh Thu Sàn (Phí Đăng Ký & Thuế Hoa Hồng)"
      maxWidth="max-w-lg"
      footer={
        <div className="flex items-center justify-between w-full">
          <Button
            variant="outline"
            size="sm"
            onClick={onResetDefault}
            className="text-slate-500 hover:text-slate-700"
          >
            Khôi phục mặc định
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Hủy
            </Button>
            <Button
              size="sm"
              onClick={onSaveConfig}
              className="bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white"
            >
              Lưu cấu hình
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {configSuccessMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            {configSuccessMsg}
          </div>
        )}

        <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/40 rounded-xl text-xs text-indigo-800 dark:text-indigo-300">
          <p className="font-semibold mb-1 flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-indigo-600" />
            Công thức doanh thu sàn Admin:
          </p>
          <p>
            <strong>Doanh thu Admin</strong> = (Số Vendor × Phí Đăng Ký) + (Tổng GMV Đơn Thành Công × % Thuế Sàn)
          </p>
        </div>

        <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-600" />
            Quy tắc tính lũy tiến (Timeline Logic):
          </p>
          <p>
            Khi điều chỉnh mức phí hoặc thuế sàn, hệ thống <strong>chỉ áp dụng cho các đơn hàng và đối tác mới phát sinh từ thời điểm này trở đi</strong>. Doanh thu và thuế của các đơn hàng trong quá khứ được bảo lưu và giữ nguyên hoàn toàn.
          </p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Phí Đăng Ký Kinh Doanh Của Vendor (VNĐ / Shop)
          </label>
          <p className="text-xs text-slate-500 mb-2">
            Khoản phí cố định mỗi Vendor phải đóng để đăng ký mở gian hàng và duy trì kinh doanh trên sàn.
          </p>
          <Input
            type="number"
            min="0"
            step="100000"
            value={tempFee}
            onChange={(e) => onTempFeeChange(e.target.value)}
            placeholder="VD: 2000000"
          />
          <p className="text-xs text-indigo-600 font-medium mt-1">
            Xem trước: {formatVND(Number(tempFee) || 0)}
          </p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Tỷ Lệ Thuế / Hoa Hồng Sàn Trên Mỗi Đơn Hàng (%)
          </label>
          <p className="text-xs text-slate-500 mb-2">
            Phần trăm thuế mà sàn trích thu trên giá trị mỗi đơn hàng hoàn tất của vendor (mặc định 8%).
          </p>
          <div className="relative">
            <Input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={tempRate}
              onChange={(e) => onTempRateChange(e.target.value)}
              placeholder="VD: 8"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
              %
            </span>
          </div>
        </div>

        {/* Live Preview Box */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-slate-900/50 space-y-2">
          <h4 className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
            Dự phóng Doanh thu sàn với {summary.activeVendorsCount} Vendor hiện tại:
          </h4>
          <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Thu từ phí đăng ký ({summary.activeVendorsCount} vendor):</span>
            <strong className="text-slate-800 dark:text-slate-100">
              {formatVND(summary.activeVendorsCount * (Number(tempFee) || 0))}
            </strong>
          </div>
          <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Thu từ thuế {tempRate}% trên GMV ({formatVND(summary.totalGmv)}):</span>
            <strong className="text-slate-800 dark:text-slate-100">
              {formatVND((summary.totalGmv * (Number(tempRate) || 0)) / 100)}
            </strong>
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-sm">
            <strong className="text-indigo-600">Tổng doanh thu dự kiến:</strong>
            <strong className="text-indigo-600">
              {formatVND(
                summary.activeVendorsCount * (Number(tempFee) || 0) +
                  (summary.totalGmv * (Number(tempRate) || 0)) / 100,
              )}
            </strong>
          </div>
        </div>
      </div>
    </Modal>
  );
}
