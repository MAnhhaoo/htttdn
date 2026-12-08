import { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { Users, ShoppingBag } from 'lucide-react';
import { formatCurrency } from '../../../utils/formatHelpers';

function shortName(name, max = 14) {
  if (!name) return 'Khách hàng';
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

function formatAxisCompact(val) {
  const num = Number(val || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(0)}k`;
  return String(num);
}

function formatDateShort(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
}

export default function VendorBuyersSection({ customerReport, isDark = false }) {
  const [metric, setMetric] = useState('spend'); // 'spend' | 'items'

  const buyers = useMemo(() => customerReport?.topBuyers || [], [customerReport]);
  const totalBuyersCount = Number(customerReport?.customerCount || buyers.length || 0);
  const averageOrderValue = Number(customerReport?.commerce?.averageOrderValue || 0);

  const chartData = useMemo(
    () =>
      buyers.slice(0, 5).map((b, idx) => ({
        rank: `#${idx + 1}`,
        name: shortName(b.fullName, 14),
        fullName: b.fullName,
        totalSpend: Number(b.totalSpend || 0),
        totalItemsPurchased: Number(b.totalItemsPurchased || 0),
        orderCount: Number(b.orderCount || 0),
      })),
    [buyers],
  );

  const gridStroke = isDark ? '#223029' : '#e2e8e4';
  const axisTickFill = isDark ? '#94a89e' : '#5c6f65';
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#15201B',
        color: '#F0EDE6',
        borderRadius: '10px',
        border: '1px solid #223029',
        boxShadow: '0 6px 18px rgb(0 0 0 / 0.35)',
        fontSize: 12,
      }
    : {
        backgroundColor: '#FFFFFF',
        color: '#1A241E',
        borderRadius: '10px',
        border: '1px solid #E2E8E4',
        boxShadow: '0 6px 18px rgb(0 0 0 / 0.1)',
        fontSize: 12,
      };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
      {/* LEFT: List of Customers Who Bought From This Vendor */}
      <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col gap-4 min-w-0 transition-colors">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users className="w-5 h-5 text-[#1A3A2C] dark:text-[#DEC47E]" />
              Khách hàng đã mua tại gian hàng
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Chỉ hiển thị người mua có đơn hàng đã giao thành công tại gian hàng của bạn
            </p>
          </div>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70">
            {totalBuyersCount.toLocaleString('vi-VN')} khách hàng
          </span>
        </div>

        {buyers.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-14 text-center text-xs text-slate-400 dark:text-slate-500 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
            <ShoppingBag className="w-8 h-8 mb-2 opacity-30" />
            <p>Chưa có khách hàng nào hoàn tất mua hàng tại gian hàng của bạn.</p>
          </div>
        ) : (
          <div className="w-full rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex-1">
            <table className="w-full table-fixed text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3.5 py-2.5 w-[46%] text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                    Khách hàng
                  </th>
                  <th className="px-2.5 py-2.5 w-[22%] text-center text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                    Đơn / SL
                  </th>
                  <th className="px-3.5 py-2.5 w-[32%] text-right text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                    Tổng chi thuần
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {buyers.map((buyer, idx) => (
                  <tr
                    key={buyer.clientId}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-3.5 py-3 align-top">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-bold bg-[#EEF5F1] dark:bg-[#1A3A2C]/60 text-[#1A3A2C] dark:text-[#DEC47E] shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p
                            className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 truncate"
                            title={buyer.fullName}
                          >
                            {buyer.fullName}
                          </p>
                          {buyer.maskedEmail && (
                            <p className="text-[11px] text-slate-400 font-mono truncate">
                              {buyer.maskedEmail}
                            </p>
                          )}
                          {buyer.topProductName && (
                            <p
                              className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5"
                              title={buyer.topProductName}
                            >
                              Mua nhiều: <span className="font-medium">{buyer.topProductName}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 py-3 text-center align-top">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                        {buyer.orderCount} đơn
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {buyer.totalItemsPurchased} SP
                      </p>
                    </td>
                    <td className="px-3.5 py-3 text-right align-top">
                      <p className="text-xs sm:text-sm font-extrabold text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap tabular-nums">
                        {formatCurrency(buyer.totalSpend)}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5 whitespace-nowrap">
                        Gần nhất: {formatDateShort(buyer.lastOrderAt)}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* RIGHT: Top 5 Buyers Bar Chart */}
      <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col gap-4 min-w-0 transition-colors">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight">
              Top 5 Khách Hàng Mua Nhiều
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Phạm vi riêng gian hàng của bạn
            </p>
          </div>
          <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setMetric('spend')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                metric === 'spend'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              Tổng chi
            </button>
            <button
              type="button"
              onClick={() => setMetric('items')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                metric === 'items'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              Số SP
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl p-3.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Tổng khách đã mua
            </div>
            <div className="text-2xl font-extrabold text-[#1A3A2C] dark:text-[#8BBAA1] mt-1 tabular-nums">
              {totalBuyersCount.toLocaleString('vi-VN')}
            </div>
          </div>
          <div className="rounded-xl p-3.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/60">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Giá trị TB / đơn
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-amber-700 dark:text-[#DEC47E] mt-1 tabular-nums truncate">
              {formatCurrency(averageOrderValue)}
            </div>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="flex-1 min-h-[220px] flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
            Chưa có dữ liệu biểu đồ khách hàng.
          </div>
        ) : (
          <div className="h-60 w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 8, left: -10, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: axisTickFill, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: axisTickFill, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={metric === 'spend' ? formatAxisCompact : undefined}
                />
                <RechartsTooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) =>
                    metric === 'spend'
                      ? [formatCurrency(value), 'Tổng chi tại Shop']
                      : [`${value} SP`, 'Tổng số lượng mua']
                  }
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload;
                    return row
                      ? `${row.fullName} (${row.orderCount} đơn • ${row.totalItemsPurchased} SP)`
                      : '';
                  }}
                />
                <Bar
                  dataKey={metric === 'spend' ? 'totalSpend' : 'totalItemsPurchased'}
                  fill={metric === 'spend' ? '#1A3A2C' : '#C9A84C'}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
