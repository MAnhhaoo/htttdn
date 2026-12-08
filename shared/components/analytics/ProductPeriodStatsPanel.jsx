import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { FileSpreadsheet, Loader2, RefreshCw, AlertCircle } from 'lucide-react';

const PRODUCT_PALETTE = [
  '#0EA5E9', // Sky Blue
  '#F59E0B', // Amber
  '#10B981', // Emerald
  '#8B5CF6', // Violet
  '#F43F5E', // Rose
  '#06B6D4', // Cyan
  '#EC4899', // Pink
  '#84CC16', // Lime
  '#F97316', // Orange
  '#6366F1', // Indigo
];

const GRANULARITY_OPTIONS = [
  { id: 'month', label: 'Tháng', titleWord: 'Tháng' },
  { id: 'quarter', label: 'Quý', titleWord: 'Quý' },
  { id: 'year', label: 'Năm', titleWord: 'Năm' },
];

function formatVnd(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString('vi-VN')}₫`;
}

function shortLabel(text, maxLen = 28) {
  if (!text) return 'Sản phẩm';
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function PeriodChartTooltip({ active, payload, label, productsById, granularity, year }) {
  if (!active || !payload || payload.length === 0) return null;

  const periodHeading =
    granularity === 'year' ? `Năm ${label}` : `Kỳ ${label} / ${year}`;

  return (
    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg px-3.5 py-2.5 text-xs min-w-[210px] max-w-[300px]">
      <div className="font-bold text-slate-800 dark:text-slate-100 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
        {periodHeading}
      </div>
      <div className="space-y-1">
        {payload.map((entry) => {
          const prod = productsById.get(entry.dataKey);
          const qty = Number(entry.value || 0);
          const rev = Number(prod?.revenueByBucket?.[label] || 0);
          return (
            <div key={entry.dataKey} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color }}
                />
                <span className="text-slate-700 dark:text-slate-200 truncate">
                  {prod?.productName || entry.name}
                </span>
              </span>
              <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                {qty.toLocaleString('vi-VN')} SP · {formatVnd(rev)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Shared 2-column Top Product Statistics Panel (Month / Quarter / Year)
 * - Left: Revenue matrix table + Month/Quarter/Year toggle + Year selector + Excel export + Product filter
 * - Right: 2 KPI summary cards + Grouped vertical bar chart of sold quantities
 */
export default function ProductPeriodStatsPanel({
  fetchReport,
  onExportExcel,
  initialYear,
  limit = 5,
  isDark = false,
  refreshToken = 0,
  scopeLabel,
}) {
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const [granularity, setGranularity] = useState('quarter');
  const [selectedYear, setSelectedYear] = useState(initialYear || currentYear);
  const [selectedProductId, setSelectedProductId] = useState('all');
  const [exporting, setExporting] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [report, setReport] = useState(null);
  const [error, setError] = useState('');

  // Keep synced if parent changes initialYear (e.g. Admin global year filter)
  const [prevInitialYear, setPrevInitialYear] = useState(initialYear);
  if (initialYear && initialYear !== prevInitialYear) {
    setPrevInitialYear(initialYear);
    setSelectedYear(initialYear);
  }

  const requestKey = `${granularity}|${selectedYear}|${limit}|${refreshToken}|${reloadNonce}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let active = true;
    fetchReport({ granularity, year: selectedYear, limit })
      .then((res) => {
        if (!active) return;
        const payload = res?.data?.data ?? res?.data ?? res;
        setReport(payload || null);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err?.response?.data?.message ||
            err?.message ||
            'Không thể tải dữ liệu thống kê sản phẩm theo kỳ.',
        );
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [fetchReport, granularity, selectedYear, limit, requestKey]);

  const buckets = useMemo(() => report?.buckets || [], [report]);
  const availableYears = useMemo(() => {
    const list = report?.availableYears || [];
    if (list.length > 0) return list;
    return [currentYear, currentYear - 1];
  }, [report, currentYear]);

  const products = useMemo(
    () =>
      (report?.products || []).map((item, idx) => ({
        ...item,
        color: PRODUCT_PALETTE[idx % PRODUCT_PALETTE.length],
      })),
    [report],
  );

  // Derive safe product filter (reset to 'all' if selected product isn't in the current Top N)
  const effectiveProductId = useMemo(() => {
    if (selectedProductId === 'all') return 'all';
    return products.some((p) => p.productId === selectedProductId)
      ? selectedProductId
      : 'all';
  }, [products, selectedProductId]);

  const visibleProducts = useMemo(
    () =>
      effectiveProductId === 'all'
        ? products
        : products.filter((p) => p.productId === effectiveProductId),
    [products, effectiveProductId],
  );

  const productsById = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      map.set(p.productId, p);
    }
    return map;
  }, [products]);

  const chartData = useMemo(
    () =>
      buckets.map((b) => {
        const row = { bucket: b.label };
        for (const p of visibleProducts) {
          row[p.productId] = Number(p.quantityByBucket?.[b.key] || 0);
        }
        return row;
      }),
    [buckets, visibleProducts],
  );

  const kpiSummary = useMemo(
    () =>
      visibleProducts.reduce(
        (acc, p) => ({
          totalQuantity: acc.totalQuantity + Number(p.totalQuantity || 0),
          totalRevenue: acc.totalRevenue + Number(p.totalRevenue || 0),
        }),
        { totalQuantity: 0, totalRevenue: 0 },
      ),
    [visibleProducts],
  );

  const isSingleProduct = visibleProducts.length === 1 && effectiveProductId !== 'all';
  const periodMeta =
    GRANULARITY_OPTIONS.find((g) => g.id === granularity) || GRANULARITY_OPTIONS[1];

  const yearSubtitleText = useMemo(() => {
    if (granularity === 'year') {
      if (buckets.length >= 2) {
        return `giai đoạn ${buckets[0].label}–${buckets[buckets.length - 1].label}`;
      }
      return buckets.length === 1 ? `năm ${buckets[0].label}` : `năm ${selectedYear}`;
    }
    return `năm ${report?.year || selectedYear}`;
  }, [granularity, buckets, report, selectedYear]);

  const handleToggleProduct = useCallback((productId) => {
    setSelectedProductId((prev) => (prev === productId ? 'all' : productId));
  }, []);

  const handleExport = async () => {
    if (!onExportExcel || exporting) return;
    try {
      setExporting(true);
      await onExportExcel({
        granularity,
        year: selectedYear,
        limit,
        productId: effectiveProductId !== 'all' ? effectiveProductId : undefined,
      });
    } finally {
      setExporting(false);
    }
  };

  const gridStroke = isDark ? '#334155' : '#e2e8f0';
  const axisTickFill = isDark ? '#94a3b8' : '#64748b';

  return (
    <div className="relative">
      {loading && report && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-20 rounded-2xl bg-white/60 dark:bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Loader2 className="w-4 h-4 animate-spin text-[#1A3A2C] dark:text-[#DEC47E]" />
            <span>Đang cập nhật thống kê...</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* LEFT PANEL: Revenue Breakdown Matrix Table */}
        <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col gap-4 min-w-0 transition-colors">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Thống Kê Sản Phẩm Theo {periodMeta.titleWord}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Top {limit} theo số lượng bán • {yearSubtitleText} • Chỉ tính đơn đã giao
              </p>
            </div>
            {scopeLabel && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                {scopeLabel}
              </span>
            )}
          </div>

          {/* Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Segmented Toggle: Tháng | Quý | Năm */}
              <div
                role="tablist"
                aria-label="Chọn kỳ thống kê sản phẩm"
                className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 text-xs"
              >
                {GRANULARITY_OPTIONS.map((opt) => {
                  const isActive = granularity === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setGranularity(opt.id)}
                      className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Year Selector (hidden when comparing across Years) */}
              {granularity !== 'year' && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Năm</span>
                  <select
                    aria-label="Chọn năm thống kê sản phẩm"
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs outline-none focus:ring-2 focus:ring-[#2A5C4A]/30 cursor-pointer"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onExportExcel && (
                <button
                  type="button"
                  disabled={exporting || loading}
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {exporting ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  )}
                  <span>{exporting ? 'Đang xuất...' : 'Xuất Excel'}</span>
                </button>
              )}

              <select
                aria-label="Lọc biểu đồ theo sản phẩm"
                value={effectiveProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-medium text-xs outline-none focus:ring-2 focus:ring-[#2A5C4A]/30 min-w-[140px] max-w-[220px] cursor-pointer"
              >
                <option value="all">Tất cả</option>
                {products.map((p) => (
                  <option key={p.productId} value={p.productId}>
                    {p.rank}. {shortLabel(p.productName, 32)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Table Content */}
          {error ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 px-4 text-center rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 gap-3">
              <AlertCircle className="w-6 h-6 text-rose-600 dark:text-rose-400" />
              <p className="text-xs font-medium text-rose-700 dark:text-rose-300">{error}</p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Thử lại
              </button>
            </div>
          ) : loading && !report ? (
            <div className="flex-1 flex items-center justify-center py-16 text-xs text-slate-500 dark:text-slate-400 gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#1A3A2C] dark:text-[#DEC47E]" />
              <span>Đang tải bảng thống kê sản phẩm...</span>
            </div>
          ) : products.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-16 text-center text-xs text-slate-400 dark:text-slate-500 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              Chưa có đơn hàng đã giao nào trong {yearSubtitleText}.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 flex-1">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 min-w-[190px]">
                      SẢN PHẨM
                    </th>
                    {buckets.map((b) => (
                      <th
                        key={b.key}
                        className="px-3 py-2.5 text-right text-xs font-bold uppercase text-slate-500 dark:text-slate-400 whitespace-nowrap"
                      >
                        {b.label}
                      </th>
                    ))}
                    <th className="px-3.5 py-2.5 text-right text-xs font-bold uppercase text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      TỔNG CỘNG
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {products.map((p) => {
                    const isSelected = effectiveProductId === p.productId;
                    return (
                      <tr
                        key={p.productId}
                        tabIndex={0}
                        aria-selected={isSelected}
                        onClick={() => handleToggleProduct(p.productId)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleToggleProduct(p.productId);
                          }
                        }}
                        className={`cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2A5C4A] ${
                          isSelected
                            ? 'bg-sky-50/80 dark:bg-sky-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td
                          className={`sticky left-0 z-10 px-3.5 py-3 border-r border-slate-100 dark:border-slate-800/80 transition-colors ${
                            isSelected
                              ? 'bg-sky-50 dark:bg-slate-800'
                              : 'bg-white dark:bg-slate-900'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                              style={{ backgroundColor: p.color }}
                            />
                            <div className="min-w-0">
                              <div
                                className={`text-xs sm:text-sm font-bold leading-snug ${
                                  isSelected
                                    ? 'text-sky-700 dark:text-sky-300'
                                    : 'text-slate-800 dark:text-slate-100'
                                }`}
                                title={p.productName}
                              >
                                {p.rank}. {p.productName}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Đã bán:{' '}
                                <strong className="text-slate-700 dark:text-slate-200">
                                  {Number(p.totalQuantity || 0).toLocaleString('vi-VN')}
                                </strong>{' '}
                                •{' '}
                                <span className="underline decoration-dotted">
                                  {isSelected ? 'Đang xem biểu đồ' : 'Xem biểu đồ'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        {buckets.map((b) => (
                          <td
                            key={b.key}
                            className="px-3 py-3 text-right text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums"
                          >
                            {formatVnd(p.revenueByBucket?.[b.key] || 0)}
                          </td>
                        ))}
                        <td className="px-3.5 py-3 text-right text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                          {formatVnd(p.totalRevenue)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* RIGHT PANEL: KPI Summary Cards + Grouped Quantity Column Chart */}
        <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col gap-4 min-w-0 transition-colors">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Số Lượng Bán Theo {periodMeta.titleWord}
              </h3>
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 mt-1 truncate">
                {isSingleProduct
                  ? `${visibleProducts[0].rank}. ${visibleProducts[0].productName}`
                  : `Tất cả sản phẩm trong Top ${limit}`}
              </p>
            </div>
            {isSingleProduct && (
              <button
                type="button"
                onClick={() => setSelectedProductId('all')}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
              >
                Xem tất cả
              </button>
            )}
          </div>

          {/* 2 KPI Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl p-3.5 bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-900/60">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Tổng số lượng
              </div>
              <div className="text-2xl font-extrabold text-sky-700 dark:text-sky-400 mt-1 tabular-nums">
                {kpiSummary.totalQuantity.toLocaleString('vi-VN')}
              </div>
            </div>
            <div className="rounded-xl p-3.5 bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {isSingleProduct ? 'Doanh thu sản phẩm' : `Doanh thu Top ${limit}`}
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-rose-700 dark:text-rose-400 mt-1 tabular-nums truncate">
                {formatVnd(kpiSummary.totalRevenue)}
              </div>
            </div>
          </div>

          {/* Grouped Vertical Bar Chart */}
          {visibleProducts.length === 0 ? (
            <div className="flex-1 min-h-[250px] flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              Chưa có số liệu biểu đồ cho kỳ đã chọn.
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between min-w-0">
              <div className="overflow-x-auto">
                <div
                  className={
                    granularity === 'month' ? 'h-64 min-w-[520px] w-full' : 'h-64 w-full'
                  }
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 10, right: 10, left: -12, bottom: 4 }}
                      barGap={3}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={gridStroke}
                      />
                      <XAxis
                        dataKey="bucket"
                        tick={{ fill: axisTickFill, fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: axisTickFill, fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <RechartsTooltip
                        cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                        content={
                          <PeriodChartTooltip
                            productsById={productsById}
                            granularity={granularity}
                            year={report?.year || selectedYear}
                          />
                        }
                      />
                      {visibleProducts.map((p) => (
                        <Bar
                          key={p.productId}
                          dataKey={p.productId}
                          name={p.productName}
                          fill={p.color}
                          radius={[6, 6, 0, 0]}
                          maxBarSize={
                            isSingleProduct ? 34 : granularity === 'month' ? 12 : 18
                          }
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Interactive Color-Dot Legend + Caption */}
              <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs">
                  {products.map((p) => {
                    const dimmed =
                      effectiveProductId !== 'all' && effectiveProductId !== p.productId;
                    return (
                      <button
                        key={p.productId}
                        type="button"
                        onClick={() => handleToggleProduct(p.productId)}
                        className={`inline-flex items-center gap-1.5 transition-opacity cursor-pointer ${
                          dimmed
                            ? 'opacity-40 hover:opacity-80 text-slate-500 dark:text-slate-400'
                            : 'opacity-100 font-semibold text-slate-700 dark:text-slate-200'
                        }`}
                        title={`Lọc theo ${p.productName}`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="max-w-[150px] truncate">{p.productName}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-center text-xs text-slate-400 dark:text-slate-500">
                  Số lượng sản phẩm • {yearSubtitleText}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
