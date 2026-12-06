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
import { ShoppingBag, Package, Store, Sparkles, Award } from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatVND } from '../../../utils/formatHelpers';

export default function AnalyticsRevenueCharts({
  period,
  startDate,
  endDate,
  financeConfig,
  chartData,
  topVendors,
  topProducts,
}) {
  return (
    <>
      {/* Charts Section */}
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
              <Badge variant="outline" className="border-emerald-200 text-emerald-700 bg-emerald-50 text-xs">
                Thuế sàn: {financeConfig.commissionTaxRate}%
              </Badge>
            </div>
          </div>

          <div className="h-80">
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
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.4} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} dy={10} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  dx={-10}
                  tickFormatter={(val) =>
                    new Intl.NumberFormat('vi-VN', { notation: 'compact', compactDisplay: 'short' }).format(val)
                  }
                  width={65}
                />
                <RechartsTooltip
                  formatter={(val, name) => [formatVND(val), name]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid rgba(201,168,76,0.25)',
                    boxShadow: '0 8px 20px -4px rgb(0 0 0 / 0.12)',
                  }}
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
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.4} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 10 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} width={30} />
                <RechartsTooltip
                  formatter={(val, name) => [`${val} đơn`, name]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid rgba(201,168,76,0.25)',
                    boxShadow: '0 8px 20px -4px rgb(0 0 0 / 0.12)',
                  }}
                />
                <Legend />
                <Bar dataKey="completedOrders" name="Hoàn tất" fill="#2A5C4A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cancelledOrders" name="Bị hủy" fill="#E11D48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Leaderboards: Top Vendors & Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Vendors */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Store className="w-5 h-5 text-indigo-600" />
                Top 5 Gian Hàng Đạt Doanh Số Cao Nhất
              </h3>
              <p className="text-xs text-slate-400">
                Thống kê theo GMV hoàn tất và số thuế đã nộp về sàn
              </p>
            </div>
            <Award className="w-5 h-5 text-amber-500" />
          </div>

          {topVendors.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-slate-400 text-sm">
              <Store className="w-10 h-10 mb-2 stroke-1 text-slate-300" />
              Chưa có dữ liệu giao dịch trong kỳ đã chọn
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500 font-semibold uppercase">
                    <th className="pb-2.5">Gian hàng</th>
                    <th className="pb-2.5 text-center">Đơn hàng</th>
                    <th className="pb-2.5 text-right">Doanh số GMV</th>
                    <th className="pb-2.5 text-right">Thuế nộp sàn ({financeConfig.commissionTaxRate}%)</th>
                    <th className="pb-2.5 text-right">Thực nhận</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topVendors.map((v, i) => (
                    <tr key={v.id || i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 font-bold flex items-center justify-center text-[10px]">
                          {i + 1}
                        </span>
                        {v.name}
                      </td>
                      <td className="py-3 text-center text-slate-600 dark:text-slate-400 font-semibold">
                        {v.orderCount}
                      </td>
                      <td className="py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                        {formatVND(v.sales)}
                      </td>
                      <td className="py-3 text-right font-semibold text-emerald-600">
                        {formatVND(v.tax)}
                      </td>
                      <td className="py-3 text-right font-medium text-slate-600 dark:text-slate-300">
                        {formatVND(v.netEarnings)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Top Products */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Package className="w-5 h-5 text-purple-600" />
                Top 5 Sản Phẩm Bán Chạy Nhất
              </h3>
              <p className="text-xs text-slate-400">
                Thống kê theo số lượng sản phẩm bán ra và tổng doanh thu
              </p>
            </div>
            <Sparkles className="w-5 h-5 text-amber-500" />
          </div>

          {topProducts.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-slate-400 text-sm">
              <Package className="w-10 h-10 mb-2 stroke-1 text-slate-300" />
              Chưa có dữ liệu sản phẩm trong kỳ đã chọn
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500 font-semibold uppercase">
                    <th className="pb-2.5">Sản phẩm</th>
                    <th className="pb-2.5">Loại sản phẩm</th>
                    <th className="pb-2.5 text-center">Đã bán</th>
                    <th className="pb-2.5 text-right">Doanh số</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topProducts.map((p, i) => (
                    <tr key={p.id || i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2 max-w-[200px] truncate">
                        <span className="w-5 h-5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-600 font-bold flex items-center justify-center text-[10px]">
                          {i + 1}
                        </span>
                        <span className="truncate">{p.name}</span>
                      </td>
                      <td className="py-3 text-slate-500">
                        <Badge variant="outline" className="text-[10px] py-0 px-2">
                          {p.category}
                        </Badge>
                      </td>
                      <td className="py-3 text-center font-bold text-slate-800 dark:text-slate-100">
                        {p.quantity.toLocaleString()}
                      </td>
                      <td className="py-3 text-right font-semibold text-indigo-600">
                        {formatVND(p.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
