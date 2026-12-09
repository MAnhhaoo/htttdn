import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Package,
  ShoppingCart,
  TrendingUp,
  Star,
  AlertTriangle,
  Loader2,
  ArrowRight,
  CalendarRange,
  RefreshCw,
  FileSpreadsheet,
  Trophy,
  ClipboardList,
} from 'lucide-react';
import { getOrderStatusLabel, getOrderStatusBadgeVariant } from '@shared/utils/statusConfig';
import { useAuth } from '../../contexts/useAuth';
import { useTheme } from '../../contexts/ThemeContext';
import { dashboardService } from '../../services/dashboardService';
import { orderService } from '../../services/orderService';
import { triggerBlobDownload } from '../../services/productService';
import { reviewService } from '../../services/reviewService';
import { formatCurrency, formatShortOrderCode } from '../../utils/formatHelpers';
import { Badge, Button, useToast } from '../../components/ui';
import VendorProductQuarterlyView from './VendorProductQuarterlyView';
import VendorTopRankingsView, { VendorTopRankingsSnapshot } from './VendorTopRankingsView';

const WEEK_DAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const VENDOR_REPORT_TABS = [
  { id: 'revenue', label: 'Doanh thu', icon: TrendingUp },
  { id: 'time', label: 'HĐ theo thời gian', icon: CalendarRange },
  { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'rankings', label: 'Top xếp hạng', icon: Trophy },
  { id: 'orders', label: 'Đơn gần đây', icon: ClipboardList },
];

function toLocalDateKey(dateObj) {
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
}

function getOrderNetRatio(order) {
  const discount = Number(order?.discountAmount || 0);
  if (discount <= 0) return 1;
  const netTotal = Number(order?.totalAmount || 0);
  const grossTotal = netTotal + discount;
  return grossTotal > 0 ? netTotal / grossTotal : 1;
}

function buildVendorPeriodBuckets({
  period,
  selectedYear,
  selectedMonth,
  selectedQuarter,
  startDate,
  endDate,
  availableYears,
  latestOrderDateInYear,
}) {
  const chartDataMap = new Map();
  const addBucket = (key, name) => {
    chartDataMap.set(key, {
      name,
      revenue: 0,
      orderIds: new Set(),
      completedOrderIds: new Set(),
      cancelledOrderIds: new Set(),
    });
  };

  if (period === 'year') {
    for (let m = 1; m <= 12; m++) {
      addBucket(`${selectedYear}-${String(m).padStart(2, '0')}`, `Tháng ${m}`);
    }
    return {
      chartDataMap,
      resolveKey: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
    };
  }

  if (period === 'quarter') {
    if (selectedQuarter === 'all') {
      [1, 2, 3, 4].forEach((q) => addBucket(`${selectedYear}-Q${q}`, `Quý ${q}`));
      return {
        chartDataMap,
        resolveKey: (d) => `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`,
      };
    }
    const qNum = Number(selectedQuarter) || 1;
    const startMonth = (qNum - 1) * 3 + 1;
    for (let offset = 0; offset < 3; offset++) {
      const m = startMonth + offset;
      addBucket(`${selectedYear}-${String(m).padStart(2, '0')}`, `Tháng ${m}`);
    }
    return {
      chartDataMap,
      resolveKey: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
    };
  }

  if (period === 'month') {
    const mNum = Number(selectedMonth) || 1;
    const lastDay = new Date(selectedYear, mNum, 0).getDate();
    const mStr = String(mNum).padStart(2, '0');
    for (let day = 1; day <= lastDay; day++) {
      const dStr = String(day).padStart(2, '0');
      addBucket(`${selectedYear}-${mStr}-${dStr}`, `${dStr}/${mStr}`);
    }
    return {
      chartDataMap,
      resolveKey: (d) => toLocalDateKey(d),
    };
  }

  if (period === 'week') {
    const now = new Date();
    const refDate =
      latestOrderDateInYear ||
      (selectedYear === now.getFullYear() ? now : new Date(selectedYear, 8, 20));
    const dayOfWeek = refDate.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(
      refDate.getFullYear(),
      refDate.getMonth(),
      refDate.getDate() + diffToMonday,
    );
    for (let i = 0; i < 7; i++) {
      const cur = new Date(monday);
      cur.setDate(monday.getDate() + i);
      addBucket(
        toLocalDateKey(cur),
        `${WEEK_DAY_LABELS[i]} (${cur.getDate()}/${cur.getMonth() + 1})`,
      );
    }
    return {
      chartDataMap,
      resolveKey: (d) => toLocalDateKey(d),
    };
  }

  if (period === 'custom') {
    const start = startDate ? new Date(`${startDate}T00:00:00`) : new Date();
    const end = endDate ? new Date(`${endDate}T00:00:00`) : new Date();
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && start <= end) {
      const cursor = new Date(start);
      let guard = 0;
      while (cursor <= end && guard < 366) {
        addBucket(
          toLocalDateKey(cursor),
          `${String(cursor.getDate()).padStart(2, '0')}/${String(cursor.getMonth() + 1).padStart(2, '0')}`,
        );
        cursor.setDate(cursor.getDate() + 1);
        guard++;
      }
    }
    return {
      chartDataMap,
      resolveKey: (d) => toLocalDateKey(d),
    };
  }

  [...availableYears].reverse().forEach((yr) => {
    addBucket(`${yr}`, `Năm ${yr}`);
  });
  return {
    chartDataMap,
    resolveKey: (d) => `${d.getFullYear()}`,
  };
}

export default function Dashboard() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [exportingExcel, setExportingExcel] = useState(false);

  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentQuarter = Math.ceil(currentMonth / 3);

  // Report sub-tabs matching Admin Analytics
  const [activeReportTab, setActiveReportTab] = useState('revenue'); // 'revenue' | 'time' | 'products' | 'orders'
  const [timeTableMode, setTimeTableMode] = useState('month'); // 'month' | 'quarter' | 'year'

  // Period controls matching Admin Analytics
  const [period, setPeriod] = useState('all');
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedQuarter, setSelectedQuarter] = useState(currentQuarter);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return toLocalDateKey(d);
  });
  const [endDate, setEndDate] = useState(() => toLocalDateKey(new Date()));

  const [allProducts, setAllProducts] = useState([]);
  const [allVendorOrderDetails, setAllVendorOrderDetails] = useState([]);
  const [reviewSummary, setReviewSummary] = useState({ avgRating: '0.0', reviewCount: 0 });
  const [rankings, setRankings] = useState(null);
  const [loadedRankingsKey, setLoadedRankingsKey] = useState('');
  const [rankingsReloadTick, setRankingsReloadTick] = useState(0);

  const rankingsRequestKey = `${period}|${selectedYear}|${selectedMonth}|${selectedQuarter}|${startDate}|${endDate}|${rankingsReloadTick}`;
  const loadingRankings = loadedRankingsKey !== rankingsRequestKey;

  const currentVendorId = user?.id || user?.userID;

  const applyDashboardPayload = useCallback(
    ([productsRes, ordersRes, reviewSummaryRes]) => {
      const products = Array.isArray(productsRes) ? productsRes : productsRes?.list || [];
      const orders = Array.isArray(ordersRes) ? ordersRes : ordersRes?.list || [];
      setAllProducts(products);

      const summary = reviewSummaryRes?.summary;
      setReviewSummary({
        avgRating: summary?.avgRating || '0.0',
        reviewCount: Number(summary?.reviewCount || 0),
      });

      const vendorDetails = [];
      orders.forEach((order) => {
        const netRatio = getOrderNetRatio(order);
        (order.details || []).forEach((detail) => {
          const matchesVendor =
            !currentVendorId ||
            detail.productVariant?.productColor?.product?.vendorId === currentVendorId ||
            order.vendorId === currentVendorId;

          if (matchesVendor) {
            const itemNetRevenue = Math.round(
              (Number(detail.price) || 0) * (Number(detail.quantity) || 1) * netRatio,
            );
            vendorDetails.push({ ...detail, order, itemNetRevenue });
          }
        });
      });

      vendorDetails.sort(
        (a, b) => new Date(b.order?.createdAt || 0) - new Date(a.order?.createdAt || 0),
      );
      setAllVendorOrderDetails(vendorDetails);
    },
    [currentVendorId],
  );

  const fetchDashboardData = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const results = await Promise.all([
          dashboardService.getProducts(),
          dashboardService.getOrders(),
          reviewService.getVendorReviews({ summaryOnly: 'true' }).catch(() => null),
        ]);
        applyDashboardPayload(results);
        setRankingsReloadTick((t) => t + 1);
      } catch {
        if (!silent) toast.error('Không tải được dữ liệu tổng quan gian hàng.');
      } finally {
        setLoading(false);
      }
    },
    [applyDashboardPayload, toast],
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      dashboardService.getProducts(),
      dashboardService.getOrders(),
      reviewService.getVendorReviews({ summaryOnly: 'true' }).catch(() => null),
    ])
      .then((results) => {
        if (active) applyDashboardPayload(results);
      })
      .catch(() => {
        if (active) toast.error('Không tải được dữ liệu tổng quan gian hàng.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const handleRealtimeRefresh = () => fetchDashboardData(true);
    window.addEventListener('miva:dashboard', handleRealtimeRefresh);
    return () => {
      active = false;
      window.removeEventListener('miva:dashboard', handleRealtimeRefresh);
    };
  }, [applyDashboardPayload, fetchDashboardData, toast]);

  useEffect(() => {
    let active = true;
    const params = {
      period,
      year: selectedYear,
      ...(period === 'month' ? { month: selectedMonth } : {}),
      ...(period === 'quarter' ? { quarter: selectedQuarter } : {}),
      ...(period === 'custom' ? { startDate, endDate } : {}),
    };
    dashboardService
      .getRankings(params)
      .then((res) => {
        if (active && res) setRankings(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadedRankingsKey(rankingsRequestKey);
      });
    return () => {
      active = false;
    };
  }, [
    period,
    selectedYear,
    selectedMonth,
    selectedQuarter,
    startDate,
    endDate,
    rankingsRequestKey,
  ]);

  const availableYears = useMemo(() => {
    let minYear = currentYear;
    let maxYear = currentYear;
    allVendorOrderDetails.forEach((od) => {
      if (!od.order?.createdAt) return;
      const y = new Date(od.order.createdAt).getFullYear();
      if (!Number.isNaN(y)) {
        if (y < minYear) minYear = y;
        if (y > maxYear) maxYear = y;
      }
    });
    const years = [];
    for (let y = maxYear; y >= minYear; y--) years.push(y);
    if (years.length === 1) years.push(years[0] - 1);
    return years;
  }, [allVendorOrderDetails, currentYear]);

  const {
    overviewStats,
    revenueData,
    topProductsData,
    quarterlyProducts,
    timeTables,
    recentOrderDetails,
  } = useMemo(() => {
    let totalStock = 0;
    let lowStockCount = 0;
    allProducts.forEach((p) => {
      p.colors?.forEach((c) => {
        c.variants?.forEach((v) => {
          const stock = Number(v.stock) || 0;
          totalStock += stock;
          if (stock > 0 && stock <= 5) lowStockCount += 1;
        });
      });
    });

    let latestOrderDateInYear = null;
    allVendorOrderDetails.forEach((od) => {
      if (!od.order?.createdAt) return;
      const d = new Date(od.order.createdAt);
      if (d.getFullYear() === selectedYear) {
        if (!latestOrderDateInYear || d > latestOrderDateInYear) {
          latestOrderDateInYear = d;
        }
      }
    });

    const { chartDataMap, resolveKey } = buildVendorPeriodBuckets({
      period,
      selectedYear,
      selectedMonth,
      selectedQuarter,
      startDate,
      endDate,
      availableYears,
      latestOrderDateInYear,
    });

    let totalRevenueAllTime = 0;
    let periodRevenue = 0;
    const allVendorOrderSet = new Set();
    const pendingOrderSet = new Set();
    const periodOrderSet = new Set();
    const periodCompletedOrderSet = new Set();
    const productSales = new Map();

    // Quarterly product breakdown & multi-period tables for selectedYear / all years
    const quarterlyProdMap = new Map();
    const monthBuckets = Array.from({ length: 12 }, (_, idx) => ({
      label: `Tháng ${idx + 1}/${selectedYear}`,
      orderIds: new Set(),
      completedIds: new Set(),
      cancelledIds: new Set(),
      allAmount: 0,
      completedAmount: 0,
    }));
    const yearMap = new Map(
      availableYears.map((yr) => [
        yr,
        {
          year: yr,
          label: `Năm ${yr}`,
          orderIds: new Set(),
          completedIds: new Set(),
          cancelledIds: new Set(),
          allAmount: 0,
          completedAmount: 0,
        },
      ]),
    );

    allVendorOrderDetails.forEach((od) => {
      const orderId = od.order?.id;
      const status = od.order?.status;
      const isCompletedPaid =
        status === 'completed' && od.order?.payment?.status !== 'refunded';
      allVendorOrderSet.add(orderId);

      if (status === 'pending' || status === 'confirmed' || status === 'processing') {
        pendingOrderSet.add(orderId);
      }
      if (isCompletedPaid) {
        totalRevenueAllTime += od.itemNetRevenue;
      }

      const orderDate = new Date(od.order?.createdAt || 0);
      const orderYear = orderDate.getFullYear();
      const orderMonthIdx = orderDate.getMonth();
      const qty = Number(od.quantity) || 1;

      // Year table aggregation
      const yBucket = yearMap.get(orderYear);
      if (yBucket) {
        yBucket.orderIds.add(orderId);
        yBucket.allAmount += od.itemNetRevenue;
        if (isCompletedPaid) {
          yBucket.completedIds.add(orderId);
          yBucket.completedAmount += od.itemNetRevenue;
        } else if (status === 'cancelled') {
          yBucket.cancelledIds.add(orderId);
        }
      }

      // Month & Quarterly product aggregation for selectedYear
      if (orderYear === selectedYear) {
        const mBucket = monthBuckets[orderMonthIdx];
        if (mBucket) {
          mBucket.orderIds.add(orderId);
          mBucket.allAmount += od.itemNetRevenue;
          if (isCompletedPaid) {
            mBucket.completedIds.add(orderId);
            mBucket.completedAmount += od.itemNetRevenue;
          } else if (status === 'cancelled') {
            mBucket.cancelledIds.add(orderId);
          }
        }

        if (isCompletedPaid) {
          const qIdx = Math.min(3, Math.max(0, Math.floor(orderMonthIdx / 3)));
          const pName = od.productName || 'Sản phẩm khác';
          const pKey = od.productVariant?.productColor?.product?.id || pName;
          const entry = quarterlyProdMap.get(pKey) || {
            key: pKey,
            productName: pName,
            quarters: [0, 0, 0, 0],
            totalRevenue: 0,
            totalQuantity: 0,
          };
          entry.quarters[qIdx] += od.itemNetRevenue;
          entry.totalRevenue += od.itemNetRevenue;
          entry.totalQuantity += qty;
          quarterlyProdMap.set(pKey, entry);
        }
      }

      // Active chart bucket matching
      const matchKey = resolveKey(orderDate);
      if (chartDataMap.has(matchKey)) {
        const bucket = chartDataMap.get(matchKey);
        bucket.orderIds.add(orderId);
        if (isCompletedPaid) {
          bucket.completedOrderIds.add(orderId);
          bucket.revenue += od.itemNetRevenue;
        } else if (status === 'cancelled') {
          bucket.cancelledOrderIds.add(orderId);
        }
      }

      if (period === 'all' || chartDataMap.has(matchKey)) {
        periodOrderSet.add(orderId);
        if (isCompletedPaid) {
          periodRevenue += od.itemNetRevenue;
          periodCompletedOrderSet.add(orderId);
          const pName = od.productName || 'Sản phẩm khác';
          const cur = productSales.get(pName) || { name: pName, sales: 0, quantity: 0 };
          cur.sales += od.itemNetRevenue;
          cur.quantity += qty;
          productSales.set(pName, cur);
        }
      }
    });

    const periodOrders = periodOrderSet.size;
    const periodCompleted = periodCompletedOrderSet.size;
    const conversionRate =
      periodOrders > 0 ? ((periodCompleted / periodOrders) * 100).toFixed(1) : '0.0';

    const revSeries = Array.from(chartDataMap.values()).map((d) => ({
      name: d.name,
      revenue: d.revenue,
      orders: d.orderIds.size,
      completedOrders: d.completedOrderIds.size,
      cancelledOrders: d.cancelledOrderIds.size,
    }));

    const topProds = Array.from(productSales.values())
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 10);

    const byMonth = monthBuckets.map((m) => ({
      label: m.label,
      totalOrders: m.orderIds.size,
      completedOrders: m.completedIds.size,
      cancelledOrders: m.cancelledIds.size,
      allAmount: m.allAmount,
      completedAmount: m.completedAmount,
    }));

    const byQuarter = [0, 1, 2, 3].map((qIdx) => {
      const slice = byMonth.slice(qIdx * 3, qIdx * 3 + 3);
      return {
        label: `Quý ${qIdx + 1}/${selectedYear}`,
        totalOrders: slice.reduce((s, r) => s + r.totalOrders, 0),
        completedOrders: slice.reduce((s, r) => s + r.completedOrders, 0),
        cancelledOrders: slice.reduce((s, r) => s + r.cancelledOrders, 0),
        allAmount: slice.reduce((s, r) => s + r.allAmount, 0),
        completedAmount: slice.reduce((s, r) => s + r.completedAmount, 0),
      };
    });

    const byYear = Array.from(yearMap.values())
      .sort((a, b) => b.year - a.year)
      .map((y) => ({
        label: y.label,
        totalOrders: y.orderIds.size,
        completedOrders: y.completedIds.size,
        cancelledOrders: y.cancelledIds.size,
        allAmount: y.allAmount,
        completedAmount: y.completedAmount,
      }));

    return {
      overviewStats: {
        revenue: period === 'all' ? totalRevenueAllTime : periodRevenue,
        totalRevenueAllTime,
        totalOrders: allVendorOrderSet.size,
        periodOrders,
        periodCompleted,
        pendingOrders: pendingOrderSet.size,
        totalProducts: allProducts.length,
        totalStock,
        lowStockCount,
        conversionRate,
      },
      revenueData: revSeries,
      topProductsData: topProds,
      quarterlyProducts: Array.from(quarterlyProdMap.values()).sort(
        (a, b) => b.totalRevenue - a.totalRevenue,
      ),
      timeTables: { byMonth, byQuarter, byYear },
      recentOrderDetails: allVendorOrderDetails.slice(0, 12),
    };
  }, [
    allProducts,
    allVendorOrderDetails,
    period,
    selectedYear,
    selectedMonth,
    selectedQuarter,
    startDate,
    endDate,
    availableYears,
  ]);

  const handleExportExcel = async () => {
    try {
      setExportingExcel(true);
      const blob = await orderService.exportOrdersExcel(
        period === 'custom' ? { fromDate: startDate, toDate: endDate } : {},
      );
      triggerBlobDownload(blob, `MIVA_DoanhThu_Shop_${selectedYear}.xlsx`);
      toast.success('Đã xuất file Excel hóa đơn & doanh thu gian hàng');
    } catch {
      toast.error('Xuất Excel gian hàng thất bại');
    } finally {
      setExportingExcel(false);
    }
  };

  const activeTimeRows =
    timeTableMode === 'month'
      ? timeTables.byMonth
      : timeTableMode === 'quarter'
        ? timeTables.byQuarter
        : timeTables.byYear;

  const activeTimeTotals = useMemo(
    () =>
      activeTimeRows.reduce(
        (acc, r) => {
          acc.totalOrders += r.totalOrders;
          acc.completedOrders += r.completedOrders;
          acc.cancelledOrders += r.cancelledOrders;
          acc.allAmount += r.allAmount;
          acc.completedAmount += r.completedAmount;
          return acc;
        },
        { totalOrders: 0, completedOrders: 0, cancelledOrders: 0, allAmount: 0, completedAmount: 0 },
      ),
    [activeTimeRows],
  );

  const revenueSeriesTotals = useMemo(
    () =>
      revenueData.reduce(
        (acc, r) => {
          acc.orders += r.orders;
          acc.completedOrders += r.completedOrders;
          acc.revenue += r.revenue;
          return acc;
        },
        { orders: 0, completedOrders: 0, revenue: 0 },
      ),
    [revenueData],
  );

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#1A3A2C] dark:text-[#DEC47E]" />
      </div>
    );
  }

  const topProduct = topProductsData[0] || null;

  const activePeriodLabel =
    period === 'custom'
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
              : 'Toàn bộ thời gian';

  return (
    <div className="space-y-4 pb-8">
      {/* Row 1: Title + Horizontal Report Tabs (matching Admin) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            Tổng quan &amp; Phân tích Doanh thu
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {user?.storeName || user?.fullName || 'Đối tác MIVA'}
            </span>{' '}
            • Đang lọc:{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {activePeriodLabel}
            </strong>{' '}
            ({overviewStats.periodOrders} đơn)
          </p>
        </div>

        <div className="flex flex-nowrap items-center gap-1 bg-slate-100/90 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700/70 overflow-x-auto w-fit max-w-full">
          {VENDOR_REPORT_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeReportTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveReportTab(tab.id)}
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

      {/* Row 2: Compact 1-Row Filter & Action Bar (matching Admin) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Xem:</span>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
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
              onChange={(e) => setSelectedYear(Number(e.target.value))}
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
                  setSelectedQuarter(val === 'all' ? 'all' : Number(val));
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
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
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
                onChange={(e) => setStartDate(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 font-medium text-slate-700 dark:text-slate-200"
              />
              <span className="text-xs text-slate-400">→</span>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 font-medium text-slate-700 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  const from = new Date(today);
                  from.setDate(today.getDate() - 6);
                  setStartDate(toLocalDateKey(from));
                  setEndDate(toLocalDateKey(today));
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
                  setStartDate(toLocalDateKey(from));
                  setEndDate(toLocalDateKey(today));
                }}
                className="text-[11px] px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-[#EEF5F1] hover:text-[#1A3A2C] font-medium transition cursor-pointer"
              >
                30 ngày
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchDashboardData(false)}
            className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Tải lại
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={exportingExcel}
            className="flex items-center gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50 dark:text-emerald-300 dark:border-emerald-800"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {exportingExcel ? 'Đang xuất...' : 'Xuất Excel'}
          </Button>
        </div>
      </div>

      {/* TAB 1: DOANH THU */}
      {activeReportTab === 'revenue' && (
        <div className="space-y-4">
          {/* 5 Crisp KPI Cards (Card 1 highlighted soft emerald) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="rounded-xl p-4 bg-[#E6F4EE] dark:bg-[#143024] border border-[#B5DAC8] dark:border-[#2A5C4A] shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-[#1A3A2C] dark:text-[#AEE0C6]">
                  Doanh thu thuần
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/80 dark:bg-[#1A3A2C] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-3.5 h-3.5 text-[#1A3A2C] dark:text-[#DEC47E]" />
                </div>
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#12291F] dark:text-white leading-snug">
                  {formatCurrency(overviewStats.revenue)}
                </h2>
                <p className="text-[11px] text-[#2A5C4A] dark:text-[#8FBFA6] mt-1">
                  {overviewStats.periodCompleted} đơn hoàn tất • Tỷ lệ {overviewStats.conversionRate}%
                </p>
              </div>
            </div>

            <div className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Tổng đơn trong kỳ
                </span>
                <div className="w-7 h-7 rounded-lg bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 flex items-center justify-center">
                  <ShoppingCart className="w-3.5 h-3.5 text-[#1A3A2C] dark:text-[#6BB392]" />
                </div>
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {overviewStats.periodOrders}
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  {overviewStats.pendingOrders} cần xử lý • {overviewStats.totalOrders} toàn shop
                </p>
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
                  title={topProduct?.name || '—'}
                >
                  {topProduct?.name || 'Chưa có'}
                </h3>
                <p className="text-[11px] text-slate-400 mt-1 truncate">
                  {topProduct
                    ? `${formatCurrency(topProduct.sales)} • ${topProduct.quantity} SP`
                    : 'Chưa có đơn hoàn tất'}
                </p>
              </div>
            </div>

            <div className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Sản phẩm &amp; Tồn kho
                </span>
                <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/50 flex items-center justify-center">
                  <Package className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                </div>
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {overviewStats.totalProducts} SP
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  {overviewStats.totalStock} tồn kho • {overviewStats.lowStockCount} sắp hết
                </p>
              </div>
            </div>

            <div className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Đánh giá trung bình
                </span>
                <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center">
                  <Star className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                </div>
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {reviewSummary.avgRating} ★
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  {reviewSummary.reviewCount} lượt đánh giá
                </p>
              </div>
            </div>
          </div>

          {/* 2-Column Split: Left Revenue Chart + Right Period Detail Table */}
          <div className="grid grid-cols-1 lg:grid-cols-[11fr_9fr] gap-4 items-stretch">
            <div className="bg-white dark:bg-slate-900 transition-colors p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col">
              <div className="mb-4">
                <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Biểu đồ Doanh thu &amp; Lượng đơn hàng theo kỳ
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Doanh thu tính trên đơn giao thành công (đã trừ chiết khấu khuyến mãi)
                </p>
              </div>

              <div className="h-[300px] min-h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueData} barGap={6} barCategoryGap="24%">
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={isDark ? '#223029' : '#e2e8e4'}
                    />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: isDark ? '#94a89e' : '#5c6f65', fontSize: 11 }}
                      dy={8}
                    />
                    <YAxis
                      yAxisId="left"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: isDark ? '#94a89e' : '#5c6f65', fontSize: 11 }}
                      tickFormatter={(val) =>
                        new Intl.NumberFormat('vi-VN', {
                          notation: 'compact',
                          compactDisplay: 'short',
                        }).format(val)
                      }
                      width={54}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: isDark ? '#94a89e' : '#5c6f65', fontSize: 11 }}
                      width={32}
                    />
                    <RechartsTooltip
                      cursor={{ fill: isDark ? 'rgba(53, 117, 91, 0.14)' : 'rgba(42, 92, 74, 0.06)' }}
                      formatter={(val, name) =>
                        name === 'Doanh thu (VNĐ)' ? [formatCurrency(val), name] : [`${val} đơn`, name]
                      }
                      contentStyle={{
                        backgroundColor: isDark ? '#15201B' : '#FFFFFF',
                        color: isDark ? '#F0EDE6' : '#1A241E',
                        borderRadius: '10px',
                        border: isDark ? '1px solid #223029' : '1px solid #E2E8E4',
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      yAxisId="left"
                      dataKey="revenue"
                      name="Doanh thu (VNĐ)"
                      fill={isDark ? '#35755B' : '#2A5C4A'}
                      radius={[5, 5, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="orders"
                      name="Số đơn hàng"
                      fill="#C9A84C"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col overflow-hidden">
              <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Chi tiết theo kỳ
                </h3>
                <span className="text-[11px] text-slate-400">{revenueData.length} mốc</span>
              </div>

              <div className="flex-1 overflow-auto max-h-[330px]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-[#EEF5F1] dark:bg-slate-800 text-[#1A3A2C] dark:text-slate-300 font-semibold border-b border-[#D4E6DC] dark:border-slate-700">
                    <tr>
                      <th className="px-3 py-2.5">Kỳ</th>
                      <th className="px-2.5 py-2.5 text-center">Tổng đơn</th>
                      <th className="px-2.5 py-2.5 text-center">Hoàn tất</th>
                      <th className="px-3 py-2.5 text-right">Doanh thu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {revenueData.map((row) => (
                      <tr
                        key={row.name}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          {row.name}
                        </td>
                        <td className="px-2.5 py-2.5 text-center text-slate-600 dark:text-slate-300 font-medium">
                          {row.orders}
                        </td>
                        <td className="px-2.5 py-2.5 text-center text-emerald-600 dark:text-emerald-400 font-semibold">
                          {row.completedOrders}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap">
                          {formatCurrency(row.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {revenueData.length > 0 && (
                    <tfoot className="sticky bottom-0 bg-slate-50 dark:bg-slate-800/90 border-t border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white">
                      <tr>
                        <td className="px-3 py-2.5 uppercase text-[11px]">Tổng cộng</td>
                        <td className="px-2.5 py-2.5 text-center">{revenueSeriesTotals.orders}</td>
                        <td className="px-2.5 py-2.5 text-center text-emerald-600">
                          {revenueSeriesTotals.completedOrders}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap">
                          {formatCurrency(revenueSeriesTotals.revenue)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>

          {/* Top 5 / Top 10 Products & Customers Snapshot */}
          <VendorTopRankingsSnapshot
            rankings={rankings}
            loadingRankings={loadingRankings}
            fallbackProducts={topProductsData}
          />

          {/* Compact Operational Alerts Strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {overviewStats.lowStockCount > 0 ? (
              <Link
                to="/products"
                className="flex items-center justify-between p-3.5 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100/70 transition-colors rounded-xl border border-amber-200 dark:border-amber-800/70"
              >
                <div className="flex items-center gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Cảnh báo sắp hết hàng
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Có <strong>{overviewStats.lowStockCount}</strong> biến thể còn từ 5 sản phẩm trở xuống.
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-amber-600 shrink-0" />
              </Link>
            ) : (
              <div className="flex items-center gap-3 p-3.5 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/70">
                <Package className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Tồn kho ổn định</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Tất cả biến thể đang mở bán đều có số lượng tồn kho an toàn.
                  </p>
                </div>
              </div>
            )}

            <Link
              to="/orders"
              className="flex items-center justify-between p-3.5 bg-[#EEF5F1] dark:bg-[#1A3A2C]/30 hover:bg-[#E1EDE6] transition-colors rounded-xl border border-[#2A5C4A]/25 dark:border-[#2A5C4A]/50"
            >
              <div className="flex items-center gap-3">
                <ShoppingCart className="w-5 h-5 text-[#1A3A2C] dark:text-[#DEC47E] shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Đơn hàng cần theo dõi / xử lý
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Hiện có <strong>{overviewStats.pendingOrders}</strong> đơn đang chờ xác nhận hoặc đóng gói.
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#1A3A2C] dark:text-[#DEC47E] shrink-0" />
            </Link>
          </div>
        </div>
      )}

      {/* TAB 2: HÓA ĐƠN THEO THỜI GIAN */}
      {activeReportTab === 'time' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/40">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Bảng thống kê hóa đơn gian hàng theo thời gian
            </h3>
            <div className="flex flex-nowrap items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              {[
                { id: 'month', label: `Theo Tháng (${selectedYear})` },
                { id: 'quarter', label: `Theo Quý (${selectedYear})` },
                { id: 'year', label: 'Theo Năm / Các năm' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTimeTableMode(t.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                    timeTableMode === t.id
                      ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EEF5F1] dark:bg-slate-800 text-[#1A3A2C] dark:text-slate-300 uppercase font-semibold border-b border-[#D4E6DC] dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3">Kỳ thời gian</th>
                  <th className="px-4 py-3 text-center">Tổng số HĐ</th>
                  <th className="px-4 py-3 text-center">HĐ Hoàn tất</th>
                  <th className="px-4 py-3 text-center">HĐ Đã hủy</th>
                  <th className="px-4 py-3 text-right">Tổng tiền tất cả HĐ</th>
                  <th className="px-4 py-3 text-right">Doanh thu thuần (Hoàn tất)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeTimeRows.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">
                      {row.label}
                    </td>
                    <td className="px-4 py-3 text-center font-bold">{row.totalOrders}</td>
                    <td className="px-4 py-3 text-center font-semibold text-emerald-600">
                      {row.completedOrders}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-rose-500">
                      {row.cancelledOrders}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-700 dark:text-slate-300">
                      {formatCurrency(row.allAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
                      {formatCurrency(row.completedAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-slate-800/80 border-t-2 border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white">
                <tr>
                  <td className="px-4 py-3 uppercase">
                    {timeTableMode === 'month'
                      ? `TỔNG CỘNG 12 THÁNG (${selectedYear})`
                      : timeTableMode === 'quarter'
                        ? `TỔNG CỘNG 4 QUÝ (${selectedYear})`
                        : 'TỔNG CỘNG CÁC NĂM'}
                  </td>
                  <td className="px-4 py-3 text-center">{activeTimeTotals.totalOrders}</td>
                  <td className="px-4 py-3 text-center text-emerald-600">
                    {activeTimeTotals.completedOrders}
                  </td>
                  <td className="px-4 py-3 text-center text-rose-500">
                    {activeTimeTotals.cancelledOrders}
                  </td>
                  <td className="px-4 py-3 text-right">{formatCurrency(activeTimeTotals.allAmount)}</td>
                  <td className="px-4 py-3 text-right text-[#1A3A2C] dark:text-[#DEC47E]">
                    {formatCurrency(activeTimeTotals.completedAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SẢN PHẨM THEO KỲ (Q1 - Q4) */}
      {activeReportTab === 'products' && (
        <VendorProductQuarterlyView
          year={selectedYear}
          quarterlyProducts={quarterlyProducts}
          totalStock={overviewStats.totalStock}
          lowStockCount={overviewStats.lowStockCount}
        />
      )}

      {/* TAB 4: TOP XẾP HẠNG (TOP 5 / TOP 10 SẢN PHẨM & KHÁCH HÀNG) */}
      {activeReportTab === 'rankings' && (
        <VendorTopRankingsView
          rankings={rankings}
          loadingRankings={loadingRankings}
          isDark={isDark}
          activePeriodLabel={activePeriodLabel}
        />
      )}

      {/* TAB 5: ĐƠN GẦN ĐÂY & VẬN HÀNH */}
      {activeReportTab === 'orders' && (
        <div className="bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs p-5">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Đơn hàng gần đây của gian hàng
            </h2>
            <Link
              to="/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A3A2C] dark:text-[#DEC47E] hover:underline"
            >
              Xem &amp; Đóng gói tất cả <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                  <th className="pb-2.5">Mã đơn</th>
                  <th className="pb-2.5">Sản phẩm</th>
                  <th className="pb-2.5 text-center">SL</th>
                  <th className="pb-2.5">Trạng thái</th>
                  <th className="pb-2.5 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {recentOrderDetails.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      Chưa có đơn hàng nào phát sinh
                    </td>
                  </tr>
                ) : (
                  recentOrderDetails.map((od) => (
                    <tr
                      key={od.id}
                      className="border-b border-slate-100 dark:border-slate-800 last:border-0"
                    >
                      <td
                        className="py-2.5 text-xs font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E]"
                        title={od.order?.orderCode}
                      >
                        #{formatShortOrderCode(od.order?.orderCode || od.orderId)}
                      </td>
                      <td className="py-2.5 text-xs text-slate-700 dark:text-slate-300 max-w-[260px] truncate">
                        {od.productName}
                        {od.colorName ? ` - ${od.colorName}` : ''}
                      </td>
                      <td className="py-2.5 text-xs text-center text-slate-600 dark:text-slate-400">
                        {od.quantity}
                      </td>
                      <td className="py-2.5 text-xs">
                        <Badge variant={getOrderStatusBadgeVariant(od.order?.status)}>
                          {getOrderStatusLabel(od.order?.status)}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-xs font-bold text-right text-slate-800 dark:text-slate-100">
                        {formatCurrency(Number(od.price || 0) * Number(od.quantity || 1))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
