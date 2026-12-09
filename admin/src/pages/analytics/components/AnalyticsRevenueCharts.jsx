import { useState, useMemo } from 'react';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { Store, Package } from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatVND } from '../../../utils/formatHelpers';

export default function AnalyticsRevenueCharts({
  period,
  startDate,
  endDate,
  financeConfig,
  chartData = [],
  topVendors = [],
  topProducts = [],
}) {
  const [chartMode, setChartMode] = useState('finance'); // 'finance' | 'orders'
  const [vendorTopN, setVendorTopN] = useState(5); // 5 | 10
  const [productTopN, setProductTopN] = useState(5); // 5 | 10

  const periodTotals = useMemo(
    () =>
      chartData.reduce(
        (acc, row) => {
          acc.orders += Number(row.orders || 0);
          acc.completedOrders += Number(row.completedOrders || 0);
          acc.cancelledOrders += Number(row.cancelledOrders || 0);
          acc.gmv += Number(row.gmv || 0);
          acc.cashIn += Number(row.cashIn || 0);
          acc.adminTax += Number(row.adminTax || 0);
          return acc;
        },
        { orders: 0, completedOrders: 0, cancelledOrders: 0, gmv: 0, cashIn: 0, adminTax: 0 },
      ),
    [chartData],
  );

  return (
    <div className="space-y-4">
      {/* Main 2-Column Split: Left Chart + Right Period Detail Table */}
      <div className="grid grid-cols-1 lg:grid-cols-[11fr_9fr] gap-4 items-stretch">
        {/* LEFT: Interactive Revenue / Orders Chart */}
        <div className="bg-white dark:bg-slate-900 transition-colors p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {chartMode === 'finance'
                  ? period === 'custom'
                    ? `Doanh thu & Dòng tiền (${startDate} → ${endDate})`
                    : 'Biểu đồ Tài chính & Dòng tiền theo kỳ'
                  : 'Đơn hoàn tất vs Đơn hủy theo kỳ'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {chartMode === 'finance'
                  ? `So sánh GMV hàng hóa, Thực thu sàn và Thuế sàn (${financeConfig.commissionTaxRate}%)`
                  : 'Tỷ trọng đơn hoàn thành so với đơn bị hủy theo từng mốc thời gian'}
              </p>
            </div>

            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={() => setChartMode('finance')}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  chartMode === 'finance'
                    ? 'bg-white dark:bg-slate-700 text-[#1A3A2C] dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Dòng tiền
              </button>
              <button
                type="button"
                onClick={() => setChartMode('orders')}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  chartMode === 'orders'
                    ? 'bg-white dark:bg-slate-700 text-[#1A3A2C] dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Đơn hàng
              </button>
            </div>
          </div>

          <div className="h-[300px] min-h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'finance' ? (
                <BarChart data={chartData} barGap={6} barCategoryGap="24%">
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.4} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    tickFormatter={(val) =>
                      new Intl.NumberFormat('vi-VN', { notation: 'compact', compactDisplay: 'short' }).format(val)
                    }
                    width={58}
                  />
                  <RechartsTooltip
                    cursor={{ fill: 'rgba(42, 92, 74, 0.06)' }}
                    formatter={(val, name) => [formatVND(val), name]}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid rgba(201,168,76,0.25)',
                      boxShadow: '0 8px 20px -4px rgb(0 0 0 / 0.12)',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="gmv"
                    name="GMV Hàng Hóa"
                    fill="#2A5C4A"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="cashIn"
                    name="Thực Thu Sàn"
                    fill="#C9A84C"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="adminTax"
                    name={`Thuế sàn (${financeConfig.commissionTaxRate}%)`}
                    fill="#0D9488"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              ) : (
                <BarChart data={chartData} barGap={6} barCategoryGap="24%">
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.4} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    dy={8}
                  />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} width={34} />
                  <RechartsTooltip
                    cursor={{ fill: 'rgba(42, 92, 74, 0.06)' }}
                    formatter={(val, name) => [`${val} đơn`, name]}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid rgba(201,168,76,0.25)',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="completedOrders" name="Hoàn tất" fill="#2A5C4A" radius={[5, 5, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="cancelledOrders" name="Bị hủy" fill="#E11D48" radius={[5, 5, 0, 0]} maxBarSize={36} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* RIGHT: Period Detail Table (Chi tiết theo kỳ) */}
        <div className="bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Chi tiết theo kỳ
            </h3>
            <span className="text-[11px] text-slate-400">
              {chartData.length} mốc thời gian
            </span>
          </div>

          <div className="flex-1 overflow-auto max-h-[340px]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#EEF5F1] dark:bg-slate-800 text-[#1A3A2C] dark:text-slate-300 font-semibold border-b border-[#D4E6DC] dark:border-slate-700">
                <tr>
                  <th className="px-3 py-2.5">Kỳ</th>
                  <th className="px-2.5 py-2.5 text-center">Đơn</th>
                  <th className="px-2.5 py-2.5 text-center">Hoàn tất</th>
                  <th className="px-2.5 py-2.5 text-right">GMV</th>
                  <th className="px-3 py-2.5 text-right">Thuế sàn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {chartData.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      Chưa có dữ liệu trong kỳ đã chọn
                    </td>
                  </tr>
                ) : (
                  chartData.map((row) => (
                    <tr
                      key={row.key || row.label}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="px-2.5 py-2.5 text-center text-slate-600 dark:text-slate-300 font-medium">
                        {row.orders || 0}
                      </td>
                      <td className="px-2.5 py-2.5 text-center text-emerald-600 dark:text-emerald-400 font-semibold">
                        {row.completedOrders || 0}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {formatVND(row.gmv)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap">
                        {formatVND(row.adminTax)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {chartData.length > 0 && (
                <tfoot className="sticky bottom-0 bg-slate-50 dark:bg-slate-800/90 border-t border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white">
                  <tr>
                    <td className="px-3 py-2.5 uppercase text-[11px]">Tổng cộng</td>
                    <td className="px-2.5 py-2.5 text-center">{periodTotals.orders}</td>
                    <td className="px-2.5 py-2.5 text-center text-emerald-600">
                      {periodTotals.completedOrders}
                    </td>
                    <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                      {formatVND(periodTotals.gmv)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap">
                      {formatVND(periodTotals.adminTax)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>

      {/* Compact Top 5 / Top 10 Vendors & Products Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Store className="w-4 h-4 text-[#1A3A2C] dark:text-[#DEC47E]" />
              Top {vendorTopN} Gian hàng doanh số cao
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400">Thuế {financeConfig.commissionTaxRate}%</span>
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px]">
                {[5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setVendorTopN(n)}
                    className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                      vendorTopN === n
                        ? 'bg-[#1A3A2C] text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                    }`}
                  >
                    Top {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {topVendors.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">Chưa có dữ liệu giao dịch</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 uppercase">
                    <th className="pb-2">Gian hàng</th>
                    <th className="pb-2 text-center">Đơn</th>
                    <th className="pb-2 text-right">GMV</th>
                    <th className="pb-2 text-right">Thuế sàn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topVendors.slice(0, vendorTopN).map((v, i) => (
                    <tr key={v.id || i} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#EEF5F1] dark:bg-[#1A3A2C] text-[#1A3A2C] dark:text-[#DEC47E] font-bold flex items-center justify-center text-[10px] shrink-0">
                          {i + 1}
                        </span>
                        <span className="truncate max-w-[180px]">{v.name}</span>
                      </td>
                      <td className="py-2 text-center text-slate-600 dark:text-slate-400 font-semibold">
                        {v.orderCount}
                      </td>
                      <td className="py-2 text-right font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {formatVND(v.sales)}
                      </td>
                      <td className="py-2 text-right font-semibold text-emerald-600 whitespace-nowrap">
                        {formatVND(v.tax)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-[#C9A84C]" />
              Top {productTopN} Sản phẩm bán chạy
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400">Trong kỳ đã chọn</span>
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px]">
                {[5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setProductTopN(n)}
                    className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                      productTopN === n
                        ? 'bg-[#1A3A2C] text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                    }`}
                  >
                    Top {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {topProducts.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">Chưa có dữ liệu sản phẩm</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 uppercase">
                    <th className="pb-2">Sản phẩm</th>
                    <th className="pb-2">Danh mục</th>
                    <th className="pb-2 text-center">Đã bán</th>
                    <th className="pb-2 text-right">Doanh số</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topProducts.slice(0, productTopN).map((p, i) => (
                    <tr key={p.id || i} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2 max-w-[190px]">
                        <span className="w-5 h-5 rounded-full bg-[#FBF7EC] dark:bg-[#C9A84C]/20 text-[#B08A2E] dark:text-[#DEC47E] font-bold flex items-center justify-center text-[10px] shrink-0">
                          {i + 1}
                        </span>
                        <span className="truncate">{p.name}</span>
                      </td>
                      <td className="py-2">
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                          {p.category}
                        </Badge>
                      </td>
                      <td className="py-2 text-center font-bold text-slate-700 dark:text-slate-200">
                        {p.quantity.toLocaleString()}
                      </td>
                      <td className="py-2 text-right font-semibold text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap">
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
    </div>
  );
}
