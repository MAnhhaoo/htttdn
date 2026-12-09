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
import { Trophy, Package, Users, Loader2 } from 'lucide-react';
import { Badge } from '../../components/ui';
import { formatCurrency } from '../../utils/formatHelpers';

function shortName(name, max = 20) {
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

// Khối bảng gọn hiển thị ngay dưới biểu đồ Doanh thu (Top 5 / Top 10 sản phẩm & khách hàng của gian hàng)
export function VendorTopRankingsSnapshot({
  rankings,
  loadingRankings = false,
  fallbackProducts = [],
}) {
  const [productTopN, setProductTopN] = useState(5); // 5 | 10
  const [customerTopN, setCustomerTopN] = useState(5); // 5 | 10
  const [productMetric, setProductMetric] = useState('quantity'); // 'quantity' | 'revenue'
  const [customerMetric, setCustomerMetric] = useState('spend'); // 'spend' | 'purchase'

  const productList = useMemo(() => {
    const apiList =
      productMetric === 'revenue'
        ? rankings?.topProductsByRevenue
        : rankings?.topProductsByQuantity;
    if (Array.isArray(apiList) && apiList.length > 0) {
      return apiList.slice(0, productTopN);
    }
    return [...fallbackProducts]
      .sort((a, b) =>
        productMetric === 'revenue'
          ? (b.sales || 0) - (a.sales || 0)
          : (b.quantity || 0) - (a.quantity || 0),
      )
      .slice(0, productTopN)
      .map((p, idx) => ({
        id: p.id || `${p.name}-${idx}`,
        name: p.name,
        category: p.category || 'Sản phẩm',
        quantity: Number(p.quantity || 0),
        revenue: Number(p.sales || 0),
      }));
  }, [rankings, productMetric, productTopN, fallbackProducts]);

  const customerList = useMemo(() => {
    const apiList =
      customerMetric === 'purchase'
        ? rankings?.topCustomersByPurchase
        : rankings?.topCustomersBySpend;
    return Array.isArray(apiList) ? apiList.slice(0, customerTopN) : [];
  }, [rankings, customerMetric, customerTopN]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Top 5 / Top 10 Sản phẩm bán chạy của gian hàng */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <Package className="w-4 h-4 text-[#1A3A2C] dark:text-[#DEC47E]" />
            Top {productTopN} Sản phẩm bán chạy
          </h3>
          <div className="flex items-center gap-1.5">
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px]">
              <button
                type="button"
                onClick={() => setProductMetric('quantity')}
                className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                  productMetric === 'quantity'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                SL bán
              </button>
              <button
                type="button"
                onClick={() => setProductMetric('revenue')}
                className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                  productMetric === 'revenue'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Doanh thu
              </button>
            </div>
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

        {loadingRankings && productList.length === 0 ? (
          <div className="py-10 flex items-center justify-center text-xs text-slate-400 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Đang tải xếp hạng sản phẩm...
          </div>
        ) : productList.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Chưa có dữ liệu sản phẩm bán ra trong kỳ đã chọn
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 uppercase">
                  <th className="pb-2">Sản phẩm</th>
                  <th className="pb-2">Danh mục</th>
                  <th className="pb-2 text-center">Đã bán</th>
                  <th className="pb-2 text-right">Doanh thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {productList.map((p, i) => (
                  <tr key={p.id || i} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2 max-w-[190px]">
                      <span className="w-5 h-5 rounded-full bg-[#EEF5F1] dark:bg-[#1A3A2C] text-[#1A3A2C] dark:text-[#DEC47E] font-bold flex items-center justify-center text-[10px] shrink-0">
                        {i + 1}
                      </span>
                      <span className="truncate" title={p.name}>
                        {p.name}
                      </span>
                    </td>
                    <td className="py-2">
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                        {p.category || 'Sản phẩm'}
                      </Badge>
                    </td>
                    <td className="py-2 text-center font-bold text-slate-700 dark:text-slate-200">
                      {Number(p.quantity || 0).toLocaleString()}
                    </td>
                    <td className="py-2 text-right font-semibold text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap">
                      {formatCurrency(p.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Top 5 / Top 10 Khách hàng mua nhiều nhất của gian hàng */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#C9A84C]" />
            Top {customerTopN} Khách hàng mua nhiều nhất
          </h3>
          <div className="flex items-center gap-1.5">
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px]">
              <button
                type="button"
                onClick={() => setCustomerMetric('spend')}
                className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                  customerMetric === 'spend'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Chi tiêu
              </button>
              <button
                type="button"
                onClick={() => setCustomerMetric('purchase')}
                className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                  customerMetric === 'purchase'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                SL mua
              </button>
            </div>
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px]">
              {[5, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCustomerTopN(n)}
                  className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                    customerTopN === n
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

        {loadingRankings && customerList.length === 0 ? (
          <div className="py-10 flex items-center justify-center text-xs text-slate-400 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Đang tải xếp hạng khách hàng...
          </div>
        ) : customerList.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Chưa có khách hàng hoàn tất đơn trong kỳ đã chọn
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 uppercase">
                  <th className="pb-2">Khách hàng</th>
                  <th className="pb-2 text-center">Số đơn</th>
                  <th className="pb-2 text-center">SL SP mua</th>
                  <th className="pb-2 text-right">Tổng chi tiêu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {customerList.map((c, i) => (
                  <tr key={c.id || i} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2 max-w-[190px]">
                      <span className="w-5 h-5 rounded-full bg-[#FBF7EC] dark:bg-[#C9A84C]/20 text-[#B08A2E] dark:text-[#DEC47E] font-bold flex items-center justify-center text-[10px] shrink-0">
                        {i + 1}
                      </span>
                      <span className="truncate" title={c.name}>
                        {c.name}
                      </span>
                    </td>
                    <td className="py-2 text-center text-slate-600 dark:text-slate-400 font-semibold">
                      {c.orderCount}
                    </td>
                    <td className="py-2 text-center font-bold text-slate-700 dark:text-slate-200">
                      {Number(c.totalItemsPurchased || 0).toLocaleString()}
                    </td>
                    <td className="py-2 text-right font-semibold text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap">
                      {formatCurrency(c.totalSpend)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// Tab chuyên biệt "Top xếp hạng" của Vendor với biểu đồ cột Top 5 / Top 10 sản phẩm & khách hàng
export default function VendorTopRankingsView({
  rankings,
  loadingRankings = false,
  isDark = false,
  activePeriodLabel = '',
}) {
  const [topN, setTopN] = useState(5); // 5 | 10
  const [productMetric, setProductMetric] = useState('quantity'); // 'quantity' | 'revenue'
  const [customerMetric, setCustomerMetric] = useState('spend'); // 'spend' | 'purchase'

  const productData = useMemo(() => {
    const source =
      productMetric === 'revenue'
        ? rankings?.topProductsByRevenue || []
        : rankings?.topProductsByQuantity || [];
    return source.slice(0, topN).map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      name: shortName(p.name, 18),
      fullName: p.name,
      category: p.category || 'Sản phẩm',
      quantity: Number(p.quantity || 0),
      revenue: Number(p.revenue || 0),
      orderCount: Number(p.orderCount || 0),
    }));
  }, [rankings, productMetric, topN]);

  const customerData = useMemo(() => {
    const source =
      customerMetric === 'purchase'
        ? rankings?.topCustomersByPurchase || []
        : rankings?.topCustomersBySpend || [];
    return source.slice(0, topN).map((c, idx) => ({
      rank: idx + 1,
      id: c.id,
      name: shortName(c.name, 18),
      fullName: c.name,
      totalSpend: Number(c.totalSpend || 0),
      totalItemsPurchased: Number(c.totalItemsPurchased || 0),
      orderCount: Number(c.orderCount || 0),
    }));
  }, [rankings, customerMetric, topN]);

  return (
    <div className="space-y-4">
      {/* Header bar with Top 5 / Top 10 switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs">
        <div>
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#C9A84C]" />
            Biểu đồ Xếp hạng Top {topN} Sản phẩm &amp; Khách hàng của gian hàng
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Kỳ lọc: <strong className="text-slate-700 dark:text-slate-200">{activePeriodLabel}</strong> • Chuyển nhanh chế độ hiển thị Top 5 hoặc Top 10
          </p>
        </div>

        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg self-start sm:self-auto">
          {[5, 10].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setTopN(n)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                topN === n
                  ? 'bg-[#1A3A2C] text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Top {n}
            </button>
          ))}
        </div>
      </div>

      {loadingRankings && !rankings ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#1A3A2C]" />
          Đang tổng hợp bảng xếp hạng của gian hàng...
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* LEFT: Top 5 / Top 10 Products BarChart + Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#1A3A2C] dark:text-[#DEC47E]" />
                Top {topN} Sản phẩm bán chạy
              </h3>
              <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px]">
                <button
                  type="button"
                  onClick={() => setProductMetric('quantity')}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    productMetric === 'quantity'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  Số lượng bán
                </button>
                <button
                  type="button"
                  onClick={() => setProductMetric('revenue')}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    productMetric === 'revenue'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  Doanh thu
                </button>
              </div>
            </div>

            {productData.length === 0 ? (
              <div className="py-14 text-center text-xs text-slate-400">
                Chưa có dữ liệu sản phẩm bán ra trong kỳ đã chọn.
              </div>
            ) : (
              <>
                <div className="h-[300px] min-h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={productData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke={isDark ? '#223029' : '#e2e8e4'}
                      />
                      <XAxis
                        type="number"
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={productMetric === 'revenue' ? formatAxisCurrency : undefined}
                        tick={{ fill: isDark ? '#94a89e' : '#5c6f65', fontSize: 11 }}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={126}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#d1dcd6' : '#334155', fontSize: 11 }}
                      />
                      <RechartsTooltip
                        cursor={{ fill: isDark ? 'rgba(53, 117, 91, 0.14)' : 'rgba(42, 92, 74, 0.06)' }}
                        formatter={(val) =>
                          productMetric === 'revenue'
                            ? [formatCurrency(val), 'Doanh thu']
                            : [`${val} SP`, 'Số lượng bán']
                        }
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                        contentStyle={{
                          backgroundColor: isDark ? '#15201B' : '#FFFFFF',
                          color: isDark ? '#F0EDE6' : '#1A241E',
                          borderRadius: '10px',
                          border: isDark ? '1px solid #223029' : '1px solid #E2E8E4',
                          fontSize: 12,
                        }}
                      />
                      <Bar
                        dataKey={productMetric === 'revenue' ? 'revenue' : 'quantity'}
                        fill={productMetric === 'revenue' ? '#1A3A2C' : '#3C8C6C'}
                        radius={[0, 5, 5, 0]}
                        maxBarSize={24}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EEF5F1] dark:bg-slate-800 text-[#1A3A2C] dark:text-slate-300 font-semibold border-b border-[#D4E6DC] dark:border-slate-700">
                      <tr>
                        <th className="px-3 py-2 text-center w-10">#</th>
                        <th className="px-3 py-2">Sản phẩm</th>
                        <th className="px-2.5 py-2 text-center">Đã bán</th>
                        <th className="px-3 py-2 text-right">Doanh thu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {productData.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2 text-center font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
                            {p.rank}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              {p.fullName}
                            </div>
                            <div className="text-[10px] text-slate-400">{p.category}</div>
                          </td>
                          <td className="px-2.5 py-2 text-center font-bold text-slate-700 dark:text-slate-200">
                            {p.quantity.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap">
                            {formatCurrency(p.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* RIGHT: Top 5 / Top 10 Customers BarChart + Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#C9A84C]" />
                Top {topN} Khách hàng mua nhiều nhất
              </h3>
              <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px]">
                <button
                  type="button"
                  onClick={() => setCustomerMetric('spend')}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    customerMetric === 'spend'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  Tổng chi tiêu
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerMetric('purchase')}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    customerMetric === 'purchase'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  SL SP đã mua
                </button>
              </div>
            </div>

            {customerData.length === 0 ? (
              <div className="py-14 text-center text-xs text-slate-400">
                Chưa có dữ liệu khách hàng mua hàng trong kỳ đã chọn.
              </div>
            ) : (
              <>
                <div className="h-[300px] min-h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={customerData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke={isDark ? '#223029' : '#e2e8e4'}
                      />
                      <XAxis
                        type="number"
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={customerMetric === 'spend' ? formatAxisCurrency : undefined}
                        tick={{ fill: isDark ? '#94a89e' : '#5c6f65', fontSize: 11 }}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={126}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#d1dcd6' : '#334155', fontSize: 11 }}
                      />
                      <RechartsTooltip
                        cursor={{ fill: isDark ? 'rgba(201, 168, 76, 0.12)' : 'rgba(201, 168, 76, 0.08)' }}
                        formatter={(val) =>
                          customerMetric === 'spend'
                            ? [formatCurrency(val), 'Tổng chi tiêu']
                            : [`${val} SP`, 'SL SP đã mua']
                        }
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                        contentStyle={{
                          backgroundColor: isDark ? '#15201B' : '#FFFFFF',
                          color: isDark ? '#F0EDE6' : '#1A241E',
                          borderRadius: '10px',
                          border: isDark ? '1px solid #223029' : '1px solid #E2E8E4',
                          fontSize: 12,
                        }}
                      />
                      <Bar
                        dataKey={customerMetric === 'spend' ? 'totalSpend' : 'totalItemsPurchased'}
                        fill={customerMetric === 'spend' ? '#C9A84C' : '#0D9488'}
                        radius={[0, 5, 5, 0]}
                        maxBarSize={24}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EEF5F1] dark:bg-slate-800 text-[#1A3A2C] dark:text-slate-300 font-semibold border-b border-[#D4E6DC] dark:border-slate-700">
                      <tr>
                        <th className="px-3 py-2 text-center w-10">#</th>
                        <th className="px-3 py-2">Khách hàng</th>
                        <th className="px-2.5 py-2 text-center">Số đơn</th>
                        <th className="px-2.5 py-2 text-center">SL SP mua</th>
                        <th className="px-3 py-2 text-right">Tổng chi tiêu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {customerData.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2 text-center font-bold text-[#B08A2E] dark:text-[#DEC47E]">
                            {c.rank}
                          </td>
                          <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">
                            {c.fullName}
                          </td>
                          <td className="px-2.5 py-2 text-center text-slate-600 dark:text-slate-300 font-medium">
                            {c.orderCount}
                          </td>
                          <td className="px-2.5 py-2 text-center font-bold text-slate-700 dark:text-slate-200">
                            {c.totalItemsPurchased.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap">
                            {formatCurrency(c.totalSpend)}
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
      )}
    </div>
  );
}
