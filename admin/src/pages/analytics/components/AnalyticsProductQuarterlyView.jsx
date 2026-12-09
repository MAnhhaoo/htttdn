import { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from 'recharts';
import { Package, ShoppingBag, Trophy, Layers, BarChart3, Search } from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatVND } from '../../../utils/formatHelpers';

const BAR_COLORS = [
  '#1A3A2C',
  '#3C8C6C',
  '#6BB392',
  '#C9A84C',
  '#4A779D',
  '#0D9488',
  '#D97706',
  '#6366F1',
  '#DB2777',
  '#64748B',
];

function shortLabel(text, max = 18) {
  if (!text) return '—';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function formatCompactVnd(value) {
  const num = Number(value || 0);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2).replace('.', ',')} tỷ`;
  if (num >= 1_000_000) return `${Math.round(num / 1_000_000)} tr`;
  if (num >= 1_000) return `${Math.round(num / 1_000)} k`;
  return `${num} đ`;
}

export default function AnalyticsProductQuarterlyView({
  year,
  activeFilterLabel,
  top5ProductsByQuarter,
  byProduct = [],
}) {
  const [topLimit, setTopLimit] = useState(10); // 5 | 10 | 20
  const [chartTopN, setChartTopN] = useState(5); // 5 | 10
  const [searchTerm, setSearchTerm] = useState('');
  const [showAllProductsTable, setShowAllProductsTable] = useState(false);

  const reportYear = top5ProductsByQuarter?.year || year;
  const allQuarterlyProducts = useMemo(
    () =>
      top5ProductsByQuarter?.allProducts?.length
        ? top5ProductsByQuarter.allProducts
        : top5ProductsByQuarter?.products || [],
    [top5ProductsByQuarter],
  );
  const chartProducts = useMemo(
    () => allQuarterlyProducts.slice(0, chartTopN),
    [allQuarterlyProducts, chartTopN],
  );
  const totalProductsWithRevenue =
    top5ProductsByQuarter?.totalProductsCount ?? allQuarterlyProducts.length;

  const visibleQuarterlyRows = useMemo(
    () => allQuarterlyProducts.slice(0, topLimit),
    [allQuarterlyProducts, topLimit],
  );

  const quarterlyChartData = useMemo(() => {
    const qDefs = [
      { key: 'Q1', field: 'q1' },
      { key: 'Q2', field: 'q2' },
      { key: 'Q3', field: 'q3' },
      { key: 'Q4', field: 'q4' },
    ];
    return qDefs.map(({ key, field }) => {
      const row = { quarter: key };
      chartProducts.forEach((p, idx) => {
        row[`p${idx}`] = Number(p?.[field] || 0);
      });
      return row;
    });
  }, [chartProducts]);

  const kpiSummary = useMemo(() => {
    const totalRev = byProduct.reduce(
      (sum, p) => sum + Number(p.netAmount ?? p.grossAmount ?? 0),
      0,
    );
    const totalQty = byProduct.reduce(
      (sum, p) => sum + Number(p.totalQuantity || 0),
      0,
    );
    const catMap = new Map();
    byProduct.forEach((p) => {
      const key = p.categoryName || 'Khác';
      catMap.set(key, (catMap.get(key) || 0) + Number(p.netAmount ?? p.grossAmount ?? 0));
    });
    const topCategory = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1])[0] || null;
    const leader = allQuarterlyProducts[0] || null;
    return { totalRev, totalQty, topCategory, leader };
  }, [byProduct, allQuarterlyProducts]);

  const filteredAllProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return byProduct;
    return byProduct.filter(
      (p) =>
        (p.productName || '').toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q) ||
        (p.vendorName || '').toLowerCase().includes(q),
    );
  }, [byProduct, searchTerm]);

  return (
    <div className="space-y-4">
      {/* 5 Executive Product KPI Cards (Card 1 highlighted soft emerald) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-xl p-4 bg-[#E6F4EE] dark:bg-[#143024] border border-[#B5DAC8] dark:border-[#2A5C4A] shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-[#1A3A2C] dark:text-[#AEE0C6]">
              Tổng DT sản phẩm
            </span>
            <div className="w-7 h-7 rounded-lg bg-white/80 dark:bg-[#1A3A2C] flex items-center justify-center shrink-0">
              <Package className="w-3.5 h-3.5 text-[#1A3A2C] dark:text-[#DEC47E]" />
            </div>
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-[#12291F] dark:text-white">
              {formatVND(kpiSummary.totalRev)}
            </h2>
            <p className="text-[11px] text-[#2A5C4A] dark:text-[#8FBFA6] mt-1">
              {activeFilterLabel || `Kỳ lọc năm ${reportYear}`}
            </p>
          </div>
        </div>

        <div className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Tổng SL đã bán
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 flex items-center justify-center">
              <ShoppingBag className="w-3.5 h-3.5 text-[#1A3A2C] dark:text-[#6BB392]" />
            </div>
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
              {kpiSummary.totalQty.toLocaleString()} SP
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">Theo đơn hoàn tất trong kỳ</p>
          </div>
        </div>

        <div className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Sản phẩm dẫn đầu
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#FBF7EC] dark:bg-[#C9A84C]/15 flex items-center justify-center">
              <Trophy className="w-3.5 h-3.5 text-[#B08A2E] dark:text-[#DEC47E]" />
            </div>
          </div>
          <div className="min-w-0">
            <h3
              className="text-base font-bold text-slate-800 dark:text-slate-100 truncate"
              title={kpiSummary.leader?.productName || '—'}
            >
              {kpiSummary.leader?.productName || 'Chưa có'}
            </h3>
            <p className="text-[11px] text-slate-400 mt-1 truncate">
              {kpiSummary.leader
                ? `${formatVND(kpiSummary.leader.totalRevenue)} • Năm ${reportYear}`
                : 'Chưa có đơn hoàn tất'}
            </p>
          </div>
        </div>

        <div className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Danh mục dẫn đầu
            </span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/50 flex items-center justify-center">
              <Layers className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            </div>
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate">
              {kpiSummary.topCategory?.[0] || 'Chưa có'}
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">
              {kpiSummary.topCategory ? formatVND(kpiSummary.topCategory[1]) : '0 đ'}
            </p>
          </div>
        </div>

        <div className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              SP có doanh thu
            </span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center shrink-0">
              <BarChart3 className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
            </div>
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
              {totalProductsWithRevenue.toLocaleString()}
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">Gộp theo quý năm {reportYear}</p>
          </div>
        </div>
      </div>

      {/* 2-Column Split: Left Top 5 / Top 10 Bar Chart + Right Quarterly Detail Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-[5fr_6fr] gap-4 items-stretch">
        {/* LEFT: Top 5 / Top 10 Products Revenue by Quarter Chart */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-2xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Top {chartTopN} sản phẩm: doanh thu theo kỳ
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-400">Năm {reportYear}</span>
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md text-[11px]">
                {[5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setChartTopN(n)}
                    className={`px-2 py-0.5 rounded font-semibold transition cursor-pointer ${
                      chartTopN === n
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

          {chartProducts.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-16 text-xs text-slate-400">
              Chưa có dữ liệu đơn hàng hoàn tất trong năm {reportYear}.
            </div>
          ) : (
            <div className="h-[340px] min-h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={quarterlyChartData} margin={{ top: 10, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.45} />
                  <XAxis dataKey="quarter" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatCompactVnd}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    width={54}
                  />
                  <RechartsTooltip
                    formatter={(val, name) => [formatVND(val), name]}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid rgba(201,168,76,0.25)',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                  {chartProducts.map((p, idx) => (
                    <Bar
                      key={p.productId}
                      dataKey={`p${idx}`}
                      name={shortLabel(p.productName, 18)}
                      fill={BAR_COLORS[idx % BAR_COLORS.length]}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={24}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* RIGHT: Quarterly Product Detail Table (Chi tiết theo kỳ) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xs flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Chi tiết theo kỳ
            </h3>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400">Hiển thị:</span>
              <select
                value={topLimit}
                onChange={(e) => setTopLimit(Number(e.target.value))}
                aria-label="Số lượng sản phẩm hiển thị"
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value={5}>Top 5</option>
                <option value={10}>Top 10</option>
                <option value={20}>Top 20</option>
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-auto max-h-[340px]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 text-slate-700 dark:text-slate-200">
                <tr className="bg-[#EEF5F1] dark:bg-slate-800 border-b border-[#D4E6DC] dark:border-slate-700">
                  <th rowSpan={2} className="px-3 py-2 font-semibold align-middle">
                    Top {topLimit} sản phẩm
                  </th>
                  <th
                    colSpan={4}
                    className="px-2 py-1.5 text-center font-bold text-[#1A3A2C] dark:text-[#DEC47E] border-b border-[#D4E6DC] dark:border-slate-700"
                  >
                    Năm {reportYear}
                  </th>
                  <th rowSpan={2} className="px-3 py-2 text-right font-bold align-middle whitespace-nowrap">
                    Tổng cộng
                  </th>
                </tr>
                <tr className="bg-[#F5FAF7] dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400">
                  <th className="px-2 py-1.5 text-right">Q1</th>
                  <th className="px-2 py-1.5 text-right">Q2</th>
                  <th className="px-2 py-1.5 text-right">Q3</th>
                  <th className="px-2 py-1.5 text-right">Q4</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleQuarterlyRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      Chưa có dữ liệu sản phẩm theo quý.
                    </td>
                  </tr>
                ) : (
                  visibleQuarterlyRows.map((p) => (
                    <tr
                      key={p.productId}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 max-w-[180px]">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 truncate" title={p.productName}>
                          {p.rank}. {p.productName}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {p.category} • Đã bán {p.totalQuantity}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {p.q1 > 0 ? p.q1.toLocaleString('vi-VN') : '0'}
                      </td>
                      <td className="px-2 py-2.5 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {p.q2 > 0 ? p.q2.toLocaleString('vi-VN') : '0'}
                      </td>
                      <td className="px-2 py-2.5 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {p.q3 > 0 ? p.q3.toLocaleString('vi-VN') : '0'}
                      </td>
                      <td className="px-2 py-2.5 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {p.q4 > 0 ? p.q4.toLocaleString('vi-VN') : '0'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatVND(p.totalRevenue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Đang hiển thị <strong>{visibleQuarterlyRows.length}/{totalProductsWithRevenue}</strong> sản phẩm dẫn đầu theo bộ lọc Top {topLimit}
            </span>
            <button
              type="button"
              onClick={() => setShowAllProductsTable((v) => !v)}
              className="font-semibold text-[#1A3A2C] dark:text-[#DEC47E] hover:underline cursor-pointer"
            >
              {showAllProductsTable
                ? 'Ẩn danh sách toàn bộ SP'
                : `Xem toàn bộ (${byProduct.length} SP)`}
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Full Product Statistics Table */}
      {showAllProductsTable && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/40">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Toàn bộ sản phẩm phát sinh doanh số ({filteredAllProducts.length})
            </h4>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Lọc nhanh tên SP, danh mục, gian hàng..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 outline-none"
              />
            </div>
          </div>
          <div className="overflow-x-auto max-h-[360px]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase font-semibold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-3 py-2.5 text-center w-12">STT</th>
                  <th className="px-3 py-2.5">Sản phẩm</th>
                  <th className="px-3 py-2.5">Loại SP</th>
                  <th className="px-3 py-2.5">Gian hàng</th>
                  <th className="px-3 py-2.5 text-center">Số HĐ</th>
                  <th className="px-3 py-2.5 text-center">SL bán</th>
                  <th className="px-3 py-2.5 text-right">Doanh thu hoàn tất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAllProducts.map((prod, idx) => (
                  <tr key={prod.productId || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100 max-w-xs truncate">
                      {prod.productName}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant="outline" className="text-[10px]">{prod.categoryName}</Badge>
                    </td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{prod.vendorName}</td>
                    <td className="px-3 py-2 text-center font-semibold">{prod.orderCount || 0}</td>
                    <td className="px-3 py-2 text-center font-bold text-[#2A5C4A] dark:text-[#6BB392]">
                      {prod.totalQuantity || 0}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
                      {formatVND(prod.netAmount ?? prod.grossAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
