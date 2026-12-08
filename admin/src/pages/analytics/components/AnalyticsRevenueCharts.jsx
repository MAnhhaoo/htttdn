import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import { ShoppingBag, BarChart3 } from 'lucide-react';
import { Badge } from '../../../components/ui';
import { useTheme } from '../../../contexts/useTheme';
import { formatVND } from '../../../utils/formatHelpers';

export default function AnalyticsRevenueCharts({
  period,
  startDate,
  endDate,
  financeConfig,
  chartData = [],
}) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const hasChartData = Array.isArray(chartData) && chartData.length > 0;
  const gridStroke = isDark ? '#334155' : '#cbd5e1';
  const axisTickFill = isDark ? '#94a3b8' : '#64748b';
  const tooltipContentStyle = isDark
    ? {
        backgroundColor: '#0f172a',
        border: '1px solid #334155',
        borderRadius: '10px',
        color: '#f1f5f9',
        boxShadow: '0 8px 20px -4px rgb(0 0 0 / 0.45)',
        fontSize: '12px',
      }
    : {
        backgroundColor: '#ffffff',
        border: '1px solid rgba(201,168,76,0.25)',
        borderRadius: '10px',
        color: '#0f172a',
        boxShadow: '0 8px 20px -4px rgb(0 0 0 / 0.12)',
        fontSize: '12px',
      };
  const tooltipLabelStyle = { color: isDark ? '#f1f5f9' : '#0f172a', fontWeight: 600 };
  const tooltipItemStyle = { color: isDark ? '#cbd5e1' : '#334155' };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Revenue & Tax Trends Chart */}
      <div className="lg:col-span-2 bg-white dark:bg-slate-900 transition-colors p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-2">
          <div>
            <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              {period === 'custom'
                ? `Biểu Đồ Tài Chính & Dòng Tiền Theo Ngày (${startDate} - ${endDate})`
                : 'Biểu Đồ Tài Chính & Dòng Tiền Theo Kỳ'}
            </h3>
            <p className="text-xs text-slate-400">
              So sánh Thực thu sàn (Cash-in), GMV hàng hóa, và Doanh thu thuế Admin ({financeConfig.commissionTaxRate}%)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-xs">
              Thuế sàn: {financeConfig.commissionTaxRate}%
            </Badge>
          </div>
        </div>

        <div className="h-80">
          {!hasChartData ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-sm border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <BarChart3 className="w-8 h-8 mb-2 opacity-40" />
              <p>Chưa có dữ liệu tài chính trong kỳ thống kê này.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorGmv" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2A5C4A" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#2A5C4A" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorCashIn" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C9A84C" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#C9A84C" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorTax" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} strokeOpacity={0.4} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: axisTickFill, fontSize: 11 }} dy={10} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisTickFill, fontSize: 11 }}
                  dx={-10}
                  tickFormatter={(val) =>
                    new Intl.NumberFormat('vi-VN', { notation: 'compact', compactDisplay: 'short' }).format(val)
                  }
                  width={65}
                />
                <RechartsTooltip
                  formatter={(val, name) => [formatVND(val), name]}
                  contentStyle={tooltipContentStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="gmv"
                  name="Tổng GMV Hàng Hóa"
                  stroke="#2A5C4A"
                  fillOpacity={1}
                  fill="url(#colorGmv)"
                  strokeWidth={2.25}
                />
                <Area
                  type="monotone"
                  dataKey="cashIn"
                  name="Thực Thu Sàn (Cash-in)"
                  stroke="#C9A84C"
                  fillOpacity={1}
                  fill="url(#colorCashIn)"
                  strokeWidth={2.25}
                />
                <Area
                  type="monotone"
                  dataKey="adminTax"
                  name={`Thuế sàn thu được (${financeConfig.commissionTaxRate}%)`}
                  stroke="#0D9488"
                  fillOpacity={1}
                  fill="url(#colorTax)"
                  strokeWidth={2.25}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Order Status Breakdown Chart */}
      <div className="bg-white dark:bg-slate-900 transition-colors p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
              {period === 'custom' ? 'Đơn Hoàn Tất vs Hủy Theo Ngày' : 'Đơn Hoàn Tất vs Hủy'}
            </h3>
            <p className="text-xs text-slate-400">
              Số lượng đơn hàng phân theo mốc thời gian
            </p>
          </div>
          <ShoppingBag className="w-5 h-5 text-[#2A5C4A] dark:text-[#C9A84C]" />
        </div>

        <div className="h-80">
          {!hasChartData ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-sm border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <ShoppingBag className="w-8 h-8 mb-2 opacity-40" />
              <p>Chưa có dữ liệu đơn hàng trong kỳ thống kê này.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} strokeOpacity={0.4} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: axisTickFill, fontSize: 10 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: axisTickFill, fontSize: 11 }} width={30} />
                <RechartsTooltip
                  formatter={(val, name) => [`${val} đơn`, name]}
                  contentStyle={tooltipContentStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                />
                <Legend />
                <Bar dataKey="completedOrders" name="Hoàn tất" fill="#2A5C4A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cancelledOrders" name="Bị hủy" fill="#E11D48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
