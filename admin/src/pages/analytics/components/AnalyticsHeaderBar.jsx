import {
  Sliders,
  RefreshCw,
  FileSpreadsheet,
  Printer,
  TrendingUp,
  Package,
  CalendarRange,
  Users,
  Trophy,
} from 'lucide-react';
import { Button } from '../../../components/ui';

function toDateInputStr(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const REPORT_TABS = [
  { id: 'revenue', label: 'Doanh thu', icon: TrendingUp },
  { id: 'time', label: 'HĐ theo thời gian', icon: CalendarRange },
  { id: 'employee', label: 'HĐ theo nhân viên', icon: Users },
  { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'rankings', label: 'Top xếp hạng', icon: Trophy },
];

export default function AnalyticsHeaderBar({
  activeReportTab,
  onReportTabChange,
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
    <div className="space-y-3">
      {/* Row 1: Compact Report Title + Report Sub-Tabs */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            Báo cáo Doanh thu &amp; Vận hành Sàn
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Đang lọc:{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {period === 'custom'
                ? `Từ ${startDate} đến ${endDate}`
                : period === 'year'
                  ? `Cả năm ${selectedYear}`
                  : period === 'quarter'
                    ? selectedQuarter === 'all'
                      ? `Cả 4 quý năm ${selectedYear}`
                      : `Quý ${selectedQuarter}/${selectedYear}`
                    : period === 'month'
                      ? `Tháng ${selectedMonth}/${selectedYear}`
                      : period === 'week'
                        ? `Tuần gần nhất (${selectedYear})`
                        : 'Toàn bộ thời gian'}
            </strong>{' '}
            • {(summary.totalOrdersCount ?? 0).toLocaleString()} đơn hàng
          </p>
        </div>

        {/* Horizontal Report Navigation Tabs */}
        <div className="flex flex-nowrap items-center gap-1 bg-slate-100/90 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700/70 overflow-x-auto w-fit max-w-full">
          {REPORT_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeReportTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onReportTabChange(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Compact 1-Row Filter & Action Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Xem:</span>
            <select
              value={period}
              onChange={(e) => onPeriodChange(e.target.value)}
              aria-label="Kỳ phân tích"
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#2A5C4A]"
            >
              <option value="all">Toàn bộ thời gian</option>
              <option value="year">Theo năm</option>
              <option value="quarter">Theo quý</option>
              <option value="month">Theo tháng</option>
              <option value="week">Theo tuần</option>
              <option value="custom">Tùy chọn ngày</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Năm:</span>
            <select
              value={selectedYear}
              onChange={(e) => onSelectedYearChange(Number(e.target.value))}
              aria-label="Chọn năm"
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#2A5C4A]"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {period === 'quarter' && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Quý:</span>
              <select
                value={selectedQuarter}
                onChange={(e) => {
                  const val = e.target.value;
                  onSelectedQuarterChange(val === 'all' ? 'all' : Number(val));
                }}
                aria-label="Chọn quý"
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#2A5C4A]"
              >
                <option value="all">Cả 4 quý (Q1 - Q4)</option>
                <option value={1}>Quý 1 (T1 - T3)</option>
                <option value={2}>Quý 2 (T4 - T6)</option>
                <option value={3}>Quý 3 (T7 - T9)</option>
                <option value={4}>Quý 4 (T10 - T12)</option>
              </select>
            </div>
          )}

          {period === 'month' && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Tháng:</span>
              <select
                value={selectedMonth}
                onChange={(e) => onSelectedMonthChange(Number(e.target.value))}
                aria-label="Chọn tháng"
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#2A5C4A]"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={startDate}
                max={endDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 font-medium text-slate-700 dark:text-slate-200"
              />
              <span className="text-xs text-slate-400">→</span>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 font-medium text-slate-700 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  const from = new Date(today);
                  from.setDate(today.getDate() - 6);
                  onStartDateChange(toDateInputStr(from));
                  onEndDateChange(toDateInputStr(today));
                }}
                className="text-[11px] px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-[#EEF5F1] hover:text-[#1A3A2C] font-medium transition cursor-pointer"
              >
                7 ngày
              </button>
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  const from = new Date(today);
                  from.setDate(today.getDate() - 29);
                  onStartDateChange(toDateInputStr(from));
                  onEndDateChange(toDateInputStr(today));
                }}
                className="text-[11px] px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-[#EEF5F1] hover:text-[#1A3A2C] font-medium transition cursor-pointer"
              >
                30 ngày
              </button>
            </div>
          )}
        </div>

        {/* Right Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Xem / Tải lại
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={onExportExcel}
            disabled={exportingExcel}
            className="flex items-center gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50 dark:text-emerald-300 dark:border-emerald-800"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {exportingExcel ? 'Đang xuất...' : 'Xuất Excel'}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={onPrintPdf}
            className="flex items-center gap-1.5 text-slate-700 border-slate-200 hover:bg-slate-50 dark:text-slate-200 dark:border-slate-700"
          >
            <Printer className="w-3.5 h-3.5" />
            In / Xuất PDF
          </Button>

          <Button
            size="sm"
            onClick={onOpenConfig}
            className="flex items-center gap-1.5 bg-[#1A3A2C] hover:bg-[#2A5C4A] text-white border border-[#C9A84C]/30"
          >
            <Sliders className="w-3.5 h-3.5 text-[#DEC47E]" />
            Phí &amp; Thuế
          </Button>
        </div>
      </div>
    </div>
  );
}
