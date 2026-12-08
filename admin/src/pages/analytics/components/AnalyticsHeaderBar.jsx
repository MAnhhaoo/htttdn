import {
  Sliders,
  RefreshCw,
  Calendar,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import { Button, Badge } from '../../../components/ui';

function toDateInputStr(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function AnalyticsHeaderBar({
  loading,
  exportingExcel,
  onExportExcel,
  onPrintPdf,
  onRefresh,
  onOpenConfig,
  period,
  onPeriodChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  selectedYear,
  onSelectedYearChange,
  selectedMonth,
  onSelectedMonthChange,
  selectedQuarter,
  onSelectedQuarterChange,
  availableYears,
  summary,
}) {
  return (
    <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            Phân Tích Sàn Giao Dịch &amp; Tài Chính
            <Badge variant="outline" className="text-xs font-normal border-indigo-200 text-indigo-700 bg-indigo-50 dark:bg-indigo-950 dark:text-indigo-300">
              Admin Portal
            </Badge>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Phân tích đa chu kỳ theo Tuần, Tháng, Quý, Năm • Bảng thống kê hóa đơn theo Thời gian, Nhân viên, Sản phẩm
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onExportExcel}
            disabled={exportingExcel}
            className="flex items-center gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {exportingExcel ? 'Đang xuất...' : 'Xuất Excel'}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={onPrintPdf}
            className="flex items-center gap-1.5 text-indigo-700 border-indigo-200 hover:bg-indigo-50"
          >
            <Printer className="w-4 h-4" />
            In / Xuất PDF
          </Button>

          <Button
            variant="outline"
            onClick={onRefresh}
            className="flex items-center gap-2 text-slate-600 dark:text-slate-300 shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>

          <Button
            onClick={onOpenConfig}
            className="flex items-center gap-2 bg-gradient-to-r from-[#1A3A2C] to-[#2A5C4A] hover:from-[#234B3A] hover:to-[#35755B] text-white border border-[#C9A84C]/30 shadow-sm"
          >
            <Sliders className="w-4 h-4 text-[#C9A84C]" />
            Cấu hình Phí &amp; Thuế Sàn
          </Button>
        </div>
      </div>

      {/* Period Selector Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Kỳ phân tích:
          </span>
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
            {[
              { id: 'all', label: 'Toàn Bộ' },
              { id: 'custom', label: 'Tùy Chọn Ngày' },
              { id: 'year', label: 'Theo Năm' },
              { id: 'quarter', label: 'Theo Quý' },
              { id: 'month', label: 'Theo Tháng' },
              { id: 'week', label: 'Theo Tuần' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => onPeriodChange(p.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  period === p.id
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Period Dropdowns & Custom Date Inputs */}
        <div className="flex flex-wrap items-center gap-3">
          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500 font-medium">Từ:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => onStartDateChange(e.target.value)}
                  className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500 font-medium">Đến:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => onEndDateChange(e.target.value)}
                  className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* Quick dynamic preset buttons */}
              <div className="flex flex-wrap items-center gap-1 border-l border-slate-200 dark:border-slate-700 pl-2">
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    const from = new Date(today);
                    from.setDate(today.getDate() - 6);
                    onStartDateChange(toDateInputStr(from));
                    onEndDateChange(toDateInputStr(today));
                    onPeriodChange('custom');
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 font-medium transition"
                >
                  7 ngày qua
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    const from = new Date(today);
                    from.setDate(today.getDate() - 29);
                    onStartDateChange(toDateInputStr(from));
                    onEndDateChange(toDateInputStr(today));
                    onPeriodChange('custom');
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 font-medium transition"
                >
                  30 ngày qua
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
                    onStartDateChange(toDateInputStr(firstOfMonth));
                    onEndDateChange(toDateInputStr(today));
                    onPeriodChange('custom');
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 font-medium transition"
                >
                  Tháng này
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    const firstOfYear = new Date(today.getFullYear(), 0, 1);
                    onStartDateChange(toDateInputStr(firstOfYear));
                    onEndDateChange(toDateInputStr(today));
                    onPeriodChange('custom');
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 font-medium transition"
                >
                  Năm nay
                </button>
                <button
                  type="button"
                  onClick={() => onPeriodChange('all')}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 font-semibold transition border border-indigo-200 dark:border-indigo-800"
                >
                  Tất cả
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Năm:</span>
            <select
              value={selectedYear}
              onChange={(e) => onSelectedYearChange(Number(e.target.value))}
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {period === 'month' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Tháng:</span>
              <select
                value={selectedMonth}
                onChange={(e) => onSelectedMonthChange(Number(e.target.value))}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          {period === 'quarter' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Quý:</span>
              <select
                value={selectedQuarter}
                onChange={(e) => {
                  const val = e.target.value;
                  onSelectedQuarterChange(val === 'all' ? 'all' : Number(val));
                }}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="all">Cả 4 quý (Q1 - Q4)</option>
                <option value={1}>Quý 1 (T1 - T3)</option>
                <option value={2}>Quý 2 (T4 - T6)</option>
                <option value={3}>Quý 3 (T7 - T9)</option>
                <option value={4}>Quý 4 (T10 - T12)</option>
              </select>
            </div>
          )}

          <Badge variant="outline" className="border-indigo-100 bg-indigo-50/50 text-indigo-700 text-xs px-2.5 py-1">
            Đang lọc: {
              period === 'custom'
                ? `Từ ${startDate} đến ${endDate} (${summary.totalOrdersCount} đơn)`
                : period === 'year'
                ? `Cả năm ${selectedYear} (${summary.totalOrdersCount} / ${summary.totalSystemOrdersCount ?? 0} đơn toàn sàn)`
                : period === 'quarter'
                ? selectedQuarter === 'all'
                  ? `Cả 4 quý năm ${selectedYear} (${summary.totalOrdersCount} đơn)`
                  : `Quý ${selectedQuarter}/${selectedYear} (${summary.totalOrdersCount} đơn)`
                : period === 'month'
                ? `Tháng ${selectedMonth}/${selectedYear} (${summary.totalOrdersCount} đơn)`
                : period === 'week'
                ? `Tuần gần nhất (${selectedYear})`
                : `Toàn bộ thời gian (${summary.totalOrdersCount ?? 0} đơn)`
            }
          </Badge>
        </div>
      </div>
    </>
  );
}
