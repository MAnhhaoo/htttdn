import { useState, useMemo, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { Trophy, Users, Store, Package } from 'lucide-react';
import ProductPeriodStatsPanel from '@shared/components/analytics/ProductPeriodStatsPanel';
import { reportsApi, excelApi, downloadBlobResponse } from '../../api';
import { useToast } from '../../components/ui';
import { useTheme } from '../../contexts/useTheme';
import { formatVND } from '../../utils/formatHelpers';

function shortName(name, max = 22) {
  if (!name) return '—';
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

function formatAxisCurrency(value) {
  const num = Number(value || 0);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(0)}k`;
  return String(num);
}

export default function TopRankingCharts({
  year,
  financeConfig,
  topProducts = [],
  topProductsByRevenue = [],
  topVendors = [],
  topCustomersBySpend = [],
  topCustomersByPurchase = [],
}) {
  const { toast } = useToast();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [topN, setTopN] = useState(5); // 5 | 10
  const [productMetric, setProductMetric] = useState('revenue'); // 'revenue' | 'quantity'
  const [customerMetric, setCustomerMetric] = useState('spend'); // 'spend' | 'purchase'

  const handleFetchPeriodStats = useCallback(
    (params) => reportsApi.getTopProductsPeriod(params),
    [],
  );

  const handleExportPeriodExcel = useCallback(
    async ({ granularity, year: targetYear, limit, productId }) => {
      try {
        const res = await excelApi.exportTopProductsPeriod({
          granularity,
          year: targetYear,
          limit,
          productId,
        });
        const suffix =
          granularity === 'month'
            ? `Thang_${targetYear}`
            : granularity === 'year'
              ? 'Nam'
              : `Quy_${targetYear}`;
        await downloadBlobResponse(res, `MIVA_Top${limit}_SanPham_${suffix}.xlsx`);
        toast.success('Đã xuất file Excel thống kê sản phẩm thành công');
      } catch (err) {
        toast.error(err?.response?.data?.message || 'Xuất Excel thống kê sản phẩm thất bại');
      }
    },
    [toast],
  );

  const gridStroke = isDark ? '#334155' : '#e2e8f0';
  const axisTickFill = isDark ? '#94a3b8' : '#64748b';
  const tooltipContentStyle = isDark
    ? {
        backgroundColor: '#0f172a',
        border: '1px solid #334155',
        borderRadius: 10,
        color: '#f1f5f9',
        boxShadow: '0 8px 20px -4px rgb(0 0 0 / 0.45)',
        fontSize: 12,
      }
    : {
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 10,
        color: '#0f172a',
        boxShadow: '0 8px 20px -4px rgb(0 0 0 / 0.12)',
        fontSize: 12,
      };
  const tooltipLabelStyle = { color: isDark ? '#f1f5f9' : '#0f172a', fontWeight: 600 };
  const tooltipItemStyle = { color: isDark ? '#cbd5e1' : '#334155' };

  const productChartData = useMemo(() => {
    const source =
      productMetric === 'revenue' && topProductsByRevenue.length > 0
        ? topProductsByRevenue
        : topProducts;
    return source.slice(0, topN).map((p, idx) => ({
      rank: `#${idx + 1}`,
      name: shortName(p.name, topN === 10 ? 12 : 16),
      fullName: p.name,
      revenue: Number(p.revenue || 0),
      quantity: Number(p.quantity || 0),
    }));
  }, [topProducts, topProductsByRevenue, topN, productMetric]);

  const customerChartData = useMemo(() => {
    const source =
      customerMetric === 'spend' ? topCustomersBySpend : topCustomersByPurchase;
    return source.slice(0, topN).map((c, idx) => ({
      rank: `#${idx + 1}`,
      name: shortName(c.name, topN === 10 ? 12 : 16),
      fullName: c.name,
      totalSpend: Number(c.totalSpend || 0),
      totalItemsPurchased: Number(c.totalItemsPurchased || 0),
      orderCount: Number(c.orderCount || 0),
    }));
  }, [topCustomersBySpend, topCustomersByPurchase, topN, customerMetric]);

  const vendorChartData = useMemo(
    () =>
      topVendors.slice(0, topN).map((v, idx) => ({
        id: v.id || idx,
        rank: `#${idx + 1}`,
        name: shortName(v.name, 20),
        fullName: v.name,
        orderCount: Number(v.orderCount || 0),
        sales: Number(v.sales || 0),
        tax: Number(v.tax || 0),
        netEarnings: Number(v.netEarnings || 0),
        itemsSold: Number(v.itemsSold || 0),
      })),
    [topVendors, topN],
  );

  return (
    <div className="space-y-6">
      {/* Global Top 5 / Top 10 Switcher Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#C9A84C]" />
            Biểu đồ Xếp hạng Top 5 / Top 10 &amp; Thống kê Sản phẩm theo Tháng / Quý / Năm
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chuyển nhanh chế độ hiển thị Top 5 hoặc Top 10 cho Sản phẩm, Khách hàng (Tổng chi / Tổng mua) và Gian hàng
          </p>
        </div>

        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg self-start sm:self-auto">
          {[5, 10].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setTopN(n)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${topN === n
                ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              Top {n}
            </button>
          ))}
        </div>
      </div>

      {/* Section 1: Interactive 2-Column Product Period Stats (Month / Quarter / Year) */}
      <ProductPeriodStatsPanel
        fetchReport={handleFetchPeriodStats}
        onExportExcel={handleExportPeriodExcel}
        initialYear={year}
        limit={topN}
        isDark={isDark}
        scopeLabel="Toàn sàn MIVA"
      />

      {/* Row of 3 Top 5 / Top 10 Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Chart 2: Top 5 / Top 10 Products */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-emerald-600" />
              Top {topN} Sản phẩm nổi bật
            </h3>
            <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px]">
              <button
                type="button"
                onClick={() => setProductMetric('revenue')}
                className={`px-2 py-1 rounded font-semibold ${productMetric === 'revenue' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
              >
                Tổng tiền
              </button>
              <button
                type="button"
                onClick={() => setProductMetric('quantity')}
                className={`px-2 py-1 rounded font-semibold ${productMetric === 'quantity' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
              >
                Số lượng bán
              </button>
            </div>
          </div>

          {productChartData.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">Chưa có dữ liệu sản phẩm.</div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={productChartData} margin={{ top: 10, right: 16, left: 8, bottom: topN === 10 ? 18 : 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis
                    dataKey="name"
                    interval={0}
                    angle={topN === 10 ? -25 : 0}
                    textAnchor={topN === 10 ? 'end' : 'middle'}
                    height={topN === 10 ? 60 : 34}
                    tick={{ fill: axisTickFill, fontSize: 11 }}
                  />
                  <YAxis
                    tickFormatter={productMetric === 'revenue' ? formatAxisCurrency : undefined}
                    tick={{ fill: axisTickFill, fontSize: 11 }}
                  />
                  <RechartsTooltip
                    formatter={(val) =>
                      productMetric === 'revenue' ? [formatVND(val), 'Doanh thu'] : [`${val} SP`, 'Số lượng bán']
                    }
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                    contentStyle={tooltipContentStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                  />
                  <Bar
                    dataKey={productMetric === 'revenue' ? 'revenue' : 'quantity'}
                    fill={productMetric === 'revenue' ? '#1A3A2C' : '#2563EB'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Chart 3: Top 5 / Top 10 Customers (Total Spend vs Total Purchased) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-amber-600 shrink-0" />
              Top {topN} Khách hàng chi tiêu
            </h3>
            <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => setCustomerMetric('spend')}
                className={`px-2 py-1 rounded font-semibold ${customerMetric === 'spend' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
              >
                Tiêu dùng (VNĐ)
              </button>
              <button
                type="button"
                onClick={() => setCustomerMetric('purchase')}
                className={`px-2 py-1 rounded font-semibold ${customerMetric === 'purchase' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
              >
                SL SP đã mua
              </button>
            </div>
          </div>

          {customerChartData.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">Chưa có dữ liệu khách hàng.</div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={customerChartData} margin={{ top: 10, right: 16, left: 8, bottom: topN === 10 ? 18 : 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis
                    dataKey="name"
                    interval={0}
                    angle={topN === 10 ? -25 : 0}
                    textAnchor={topN === 10 ? 'end' : 'middle'}
                    height={topN === 10 ? 60 : 34}
                    tick={{ fill: axisTickFill, fontSize: 11 }}
                  />
                  <YAxis
                    tickFormatter={customerMetric === 'spend' ? formatAxisCurrency : undefined}
                    tick={{ fill: axisTickFill, fontSize: 11 }}
                  />
                  <RechartsTooltip
                    formatter={(val) =>
                      customerMetric === 'spend'
                        ? [formatVND(val), 'Tổng chi tiêu']
                        : [`${val} SP`, 'Tổng SP đã mua']
                    }
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                    contentStyle={tooltipContentStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                  />
                  <Bar
                    dataKey={customerMetric === 'spend' ? 'totalSpend' : 'totalItemsPurchased'}
                    fill={customerMetric === 'spend' ? '#C9A84C' : '#7C3AED'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Chart 4: Top 5 / Top 10 Vendors + Tax/Net Breakdown Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <Store className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          Top {topN} Gian hàng (Vendor) theo Doanh số &amp; Thuế sàn
        </h3>
        {vendorChartData.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Chưa có dữ liệu gian hàng trong kỳ thống kê này.
          </div>
        ) : (
          <>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={vendorChartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="name" tick={{ fill: axisTickFill, fontSize: 11 }} />
                  <YAxis tickFormatter={formatAxisCurrency} tick={{ fill: axisTickFill, fontSize: 11 }} />
                  <RechartsTooltip
                    formatter={(val) => [formatVND(val), 'Doanh số']}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                    contentStyle={tooltipContentStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                  />
                  <Bar dataKey="sales" fill="#2A5C4A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2 text-center">Hạng</th>
                    <th className="px-3 py-2">Gian hàng</th>
                    <th className="px-3 py-2 text-center">Đơn hàng</th>
                    <th className="px-3 py-2 text-right">Doanh số GMV</th>
                    <th className="px-3 py-2 text-right">
                      Thuế nộp sàn{financeConfig?.commissionTaxRate != null ? ` (${financeConfig.commissionTaxRate}%)` : ''}
                    </th>
                    <th className="px-3 py-2 text-right">Thực nhận</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {vendorChartData.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 text-center font-bold text-indigo-600 dark:text-indigo-400">{v.rank}</td>
                      <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">{v.fullName}</td>
                      <td className="px-3 py-2 text-center font-medium text-slate-600 dark:text-slate-300">
                        {v.orderCount}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-800 dark:text-slate-100">
                        {formatVND(v.sales)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatVND(v.tax)}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-slate-600 dark:text-slate-300">
                        {formatVND(v.netEarnings)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
