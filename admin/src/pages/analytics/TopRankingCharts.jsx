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
import { Trophy, Users, Store, Package, CalendarRange } from 'lucide-react';
import { formatVND } from '../../utils/formatHelpers';

const PRODUCT_COLORS = [
  '#1A3A2C',
  '#C9A84C',
  '#2563EB',
  '#EA580C',
  '#7C3AED',
  '#0D9488',
  '#3C8C6C',
  '#D97706',
  '#DB2777',
  '#64748B',
];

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
  topProducts = [],
  topProductsByRevenue = [],
  topVendors = [],
  topCustomersBySpend = [],
  topCustomersByPurchase = [],
  top5ProductsByQuarter,
}) {
  const [topN, setTopN] = useState(5); // 5 | 10
  const [productMetric, setProductMetric] = useState('revenue'); // 'revenue' | 'quantity'
  const [customerMetric, setCustomerMetric] = useState('spend'); // 'spend' | 'purchase'

  const productChartData = useMemo(() => {
    const source =
      productMetric === 'revenue' && topProductsByRevenue.length > 0
        ? topProductsByRevenue
        : topProducts;
    return source.slice(0, topN).map((p, idx) => ({
      rank: `#${idx + 1}`,
      name: shortName(p.name, 20),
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
      name: shortName(c.name, 20),
      fullName: c.name,
      totalSpend: Number(c.totalSpend || 0),
      totalItemsPurchased: Number(c.totalItemsPurchased || 0),
      orderCount: Number(c.orderCount || 0),
    }));
  }, [topCustomersBySpend, topCustomersByPurchase, topN, customerMetric]);

  const vendorChartData = useMemo(
    () =>
      topVendors.slice(0, topN).map((v, idx) => ({
        rank: `#${idx + 1}`,
        name: shortName(v.name, 20),
        fullName: v.name,
        sales: Number(v.sales || 0),
        itemsSold: Number(v.itemsSold || 0),
      })),
    [topVendors, topN],
  );

  const quarterlyProducts = useMemo(() => {
    const source = top5ProductsByQuarter?.allProducts?.length
      ? top5ProductsByQuarter.allProducts
      : top5ProductsByQuarter?.products || [];
    return source.slice(0, topN);
  }, [top5ProductsByQuarter, topN]);
  const quarterlyChartData = useMemo(() => {
    const reportYear = top5ProductsByQuarter?.year || year;
    const qDefs = [
      { quarter: 'Q1', label: `Quý 1/${reportYear}`, field: 'q1' },
      { quarter: 'Q2', label: `Quý 2/${reportYear}`, field: 'q2' },
      { quarter: 'Q3', label: `Quý 3/${reportYear}`, field: 'q3' },
      { quarter: 'Q4', label: `Quý 4/${reportYear}`, field: 'q4' },
    ];
    return qDefs.map(({ quarter, label, field }) => {
      const row = { quarter, label };
      quarterlyProducts.forEach((p, idx) => {
        row[`p${idx}`] = Number(p?.[field] || 0);
      });
      return row;
    });
  }, [top5ProductsByQuarter, year, quarterlyProducts]);

  return (
    <div className="space-y-6">
      {/* Global Top 5 / Top 10 Switcher Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#C9A84C]" />
            Biểu đồ Xếp hạng Top 5 / Top 10 &amp; Doanh thu Top 5 Sản phẩm theo Quý ({top5ProductsByQuarter?.year || year})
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
              className={`px-3.5 py-1.5 text-xs font-bold rounded-md transition-all ${topN === n
                ? 'bg-[#1A3A2C] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
            >
              Top {n}
            </button>
          ))}
        </div>
      </div>

      {/* Chart 1: Top 5 / Top 10 Products Revenue by Quarter (Q1-Q4) of Current Year */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <CalendarRange className="w-5 h-5 text-indigo-600" />
              Biểu đồ Top {topN} Sản phẩm — Tổng tiền theo Quý (Q1–Q4) năm {top5ProductsByQuarter?.year || year}
            </h3>
            <p className="text-xs text-slate-500">
              So sánh tổng doanh thu từng quý trong năm hiện hành của {topN} sản phẩm dẫn đầu
            </p>
          </div>
        </div>

        {quarterlyProducts.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Chưa có dữ liệu đơn hàng hoàn tất trong năm {top5ProductsByQuarter?.year || year}.
          </div>
        ) : (
          <>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={quarterlyChartData} margin={{ top: 10, right: 16, left: 8, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={formatAxisCurrency} tick={{ fontSize: 11 }} />
                  <RechartsTooltip
                    formatter={(val, name) => [formatVND(val), name]}
                    contentStyle={{ borderRadius: 10, fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {quarterlyProducts.map((p, idx) => (
                    <Bar
                      key={p.productId}
                      dataKey={`p${idx}`}
                      name={shortName(p.productName, 24)}
                      fill={PRODUCT_COLORS[idx % PRODUCT_COLORS.length]}
                      radius={[4, 4, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2 text-center">Hạng</th>
                    <th className="px-3 py-2">Sản phẩm</th>
                    <th className="px-3 py-2 text-right">Quý 1</th>
                    <th className="px-3 py-2 text-right">Quý 2</th>
                    <th className="px-3 py-2 text-right">Quý 3</th>
                    <th className="px-3 py-2 text-right">Quý 4</th>
                    <th className="px-3 py-2 text-right">Tổng tiền cả năm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {quarterlyProducts.map((p, idx) => (
                    <tr key={p.productId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 text-center font-bold">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-full mr-1"
                          style={{ backgroundColor: PRODUCT_COLORS[idx % PRODUCT_COLORS.length] }}
                        />
                        #{p.rank}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">{p.productName}</td>
                      <td className="px-3 py-2 text-right">{formatVND(p.q1)}</td>
                      <td className="px-3 py-2 text-right">{formatVND(p.q2)}</td>
                      <td className="px-3 py-2 text-right">{formatVND(p.q3)}</td>
                      <td className="px-3 py-2 text-right">{formatVND(p.q4)}</td>
                      <td className="px-3 py-2 text-right font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
                        {formatVND(p.totalRevenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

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
                <BarChart data={productChartData} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    tickFormatter={productMetric === 'revenue' ? formatAxisCurrency : undefined}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
                  <RechartsTooltip
                    formatter={(val) =>
                      productMetric === 'revenue' ? [formatVND(val), 'Doanh thu'] : [`${val} SP`, 'Số lượng bán']
                    }
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  />
                  <Bar
                    dataKey={productMetric === 'revenue' ? 'revenue' : 'quantity'}
                    fill={productMetric === 'revenue' ? '#1A3A2C' : '#2563EB'}
                    radius={[0, 4, 4, 0]}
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
              Top {topN} Khách hàng tiêu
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
                <BarChart data={customerChartData} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    tickFormatter={customerMetric === 'spend' ? formatAxisCurrency : undefined}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
                  <RechartsTooltip
                    formatter={(val) =>
                      customerMetric === 'spend'
                        ? [formatVND(val), 'Tổng chi tiêu']
                        : [`${val} SP`, 'Tổng SP đã mua']
                    }
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  />
                  <Bar
                    dataKey={customerMetric === 'spend' ? 'totalSpend' : 'totalItemsPurchased'}
                    fill={customerMetric === 'spend' ? '#C9A84C' : '#7C3AED'}
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Chart 4: Top 5 / Top 10 Vendors */}
      {vendorChartData.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <Store className="w-4 h-4 text-indigo-600" />
            Top {topN} Gian hàng (Vendor) theo Doanh số
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vendorChartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={formatAxisCurrency} tick={{ fontSize: 11 }} />
                <RechartsTooltip
                  formatter={(val) => [formatVND(val), 'Doanh số']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                />
                <Bar dataKey="sales" fill="#2A5C4A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
