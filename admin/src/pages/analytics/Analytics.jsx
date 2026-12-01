import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  BarChart, Bar, Legend, AreaChart, Area
} from 'recharts';
import {
  ShoppingBag, Users, Package,
  Sliders, RefreshCw, Check, Percent, Building2, Store, HelpCircle,
  Sparkles, Coins, Calendar, Wallet, CheckCircle2,
  Award, Table2, Search, Database
} from 'lucide-react';
import { reportsApi } from '../../api';
import { Button, Input, Modal, Badge } from '../../components/ui';
import { formatVND } from '../../utils/formatHelpers';

// Cấu hình tài chính mặc định
const DEFAULT_FINANCE_CONFIG = {
  vendorRegistrationFee: 2000000, // 2,000,000 VND / vendor đăng ký
  commissionTaxRate: 8,           // 8% thuế / hoa hồng sàn trên mỗi đơn hàng hoàn tất
};

const STORAGE_KEY = 'admin_platform_finance_config';

function toDateInputStr(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function Analytics() {
  const [loading, setLoading] = useState(true);

  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentQuarter = Math.ceil(currentMonth / 3);

  // Period controls: 'all' | 'custom' | 'year' | 'quarter' | 'month' | 'week'
  const [period, setPeriod] = useState('all');
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedQuarter, setSelectedQuarter] = useState(currentQuarter);
  const [availableYears, setAvailableYears] = useState([currentYear, currentYear - 1]);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return toDateInputStr(d);
  });
  const [endDate, setEndDate] = useState(() => toDateInputStr(new Date()));

  // Tab bảng thống kê đa chiều (Yêu cầu đồ án #5)
  const [statsTab, setStatsTab] = useState('month'); // 'month' | 'quarter' | 'year' | 'employee' | 'product'
  const [statsQuickFilter, setStatsQuickFilter] = useState('');

  // Cấu hình tài chính (Phí đăng ký & Thuế hoa hồng)
  const [financeConfig, setFinanceConfig] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Lỗi đọc cấu hình tài chính:', e);
    }
    return DEFAULT_FINANCE_CONFIG;
  });

  // Modal cấu hình
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [tempFee, setTempFee] = useState(financeConfig.vendorRegistrationFee);
  const [tempRate, setTempRate] = useState(financeConfig.commissionTaxRate);
  const [configSuccessMsg, setConfigSuccessMsg] = useState('');

  // Backend Analytics Data
  const [analyticsData, setAnalyticsData] = useState({
    summary: {
      totalGmv: 0,
      totalCashIn: 0,
      totalAdminRevenue: 0,
      vendorFeeRevenue: 0,
      allTimeVendorFeeRevenue: 0,
      newVendorsInPeriod: 0,
      orderTaxRevenue: 0,
      vendorNetRevenue: 0,
      totalOrdersCount: 0,
      totalSystemOrdersCount: 0,
      completedOrdersCount: 0,
      cancelledOrdersCount: 0,
      conversionRate: 0,
      activeVendorsCount: 0,
      activeClientsCount: 0,
      totalClientsCount: 0,
      totalProductsCount: 0,
    },
    chartData: [],
    topVendors: [],
    topProducts: [],
    statisticsTables: {
      byMonth: [],
      byQuarter: [],
      byYear: [],
      byEmployee: [],
      byProduct: [],
    },
  });

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      const res = await reportsApi.getAnalytics({
        period,
        year: selectedYear,
        month: selectedMonth,
        quarter: selectedQuarter,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        vendorRegistrationFee: financeConfig.vendorRegistrationFee,
        commissionTaxRate: financeConfig.commissionTaxRate,
      });

      if (res.data) {
        setAnalyticsData((prev) => ({
          ...prev,
          ...res.data,
          statisticsTables: res.data.statisticsTables || {
            byMonth: [],
            byQuarter: [],
            byYear: [],
            byEmployee: [],
            byProduct: [],
          },
        }));
        if (res.data.availableYears && res.data.availableYears.length > 0) {
          setAvailableYears(res.data.availableYears);
        }
      }
    } catch (err) {
      console.error('Error fetching analytics from backend:', err);
    } finally {
      setLoading(false);
    }
  }, [period, selectedYear, selectedMonth, selectedQuarter, startDate, endDate, financeConfig]);

  useEffect(() => {
    reportsApi.getFinanceConfig()
      .then((res) => {
        if (res.data?.current) {
          const nextFee = res.data.current.vendorRegistrationFee;
          const nextRate = res.data.current.commissionTaxRate;
          setFinanceConfig((prev) =>
            prev.vendorRegistrationFee === nextFee && prev.commissionTaxRate === nextRate
              ? prev
              : { vendorRegistrationFee: nextFee, commissionTaxRate: nextRate },
          );
        }
      })
      .catch((err) => console.error('Error fetching finance config:', err));
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  // Lưu cấu hình phí & thuế
  const handleSaveConfig = async () => {
    const newConfig = {
      vendorRegistrationFee: Math.max(0, Number(tempFee) || 0),
      commissionTaxRate: Math.max(0, Math.min(100, Number(tempRate) || 0)),
      note: `Cập nhật từ Quản trị viên: Thuế sàn ${tempRate}%, Phí đăng ký ${tempFee}đ`,
    };
    try {
      await reportsApi.updateFinanceConfig(newConfig);
      setFinanceConfig(newConfig);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));
      setConfigSuccessMsg('Đã lưu cấu hình mới! Hệ thống tính theo mốc thời gian cho đơn hàng và đối tác tiếp theo.');
      setTimeout(() => {
        setConfigSuccessMsg('');
        setIsConfigOpen(false);
        fetchAnalytics();
      }, 1200);
    } catch (err) {
      console.error('Lỗi lưu cấu hình:', err);
      // Fallback local update
      setFinanceConfig(newConfig);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));
      setConfigSuccessMsg('Đã lưu cấu hình cục bộ!');
      setTimeout(() => {
        setConfigSuccessMsg('');
        setIsConfigOpen(false);
        fetchAnalytics();
      }, 1000);
    }
  };

  const handleResetDefault = () => {
    setTempFee(DEFAULT_FINANCE_CONFIG.vendorRegistrationFee);
    setTempRate(DEFAULT_FINANCE_CONFIG.commissionTaxRate);
  };

  const openConfigModal = () => {
    setTempFee(financeConfig.vendorRegistrationFee);
    setTempRate(financeConfig.commissionTaxRate);
    setConfigSuccessMsg('');
    setIsConfigOpen(true);
  };

  const { summary, chartData, topVendors, topProducts = [], statisticsTables } = analyticsData;

  // Lọc nhanh trên RAM (useMemo - không gọi lại API) cho bảng Nhân viên & Sản phẩm
  const filteredEmployeesStats = useMemo(() => {
    const list = statisticsTables?.byEmployee || [];
    const q = statsQuickFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (e) =>
        (e.fullName || '').toLowerCase().includes(q) ||
        (e.employeeCode || '').toLowerCase().includes(q) ||
        (e.department || '').toLowerCase().includes(q)
    );
  }, [statisticsTables?.byEmployee, statsQuickFilter]);

  const filteredProductsStats = useMemo(() => {
    const list = statisticsTables?.byProduct || [];
    const q = statsQuickFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        (p.productName || '').toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q) ||
        (p.vendorName || '').toLowerCase().includes(q)
    );
  }, [statisticsTables?.byProduct, statsQuickFilter]);

  // Tính dòng Tổng cộng (Footer) cho các bảng thống kê Thời gian (Tháng / Quý / Năm)
  const timeRowsForCurrentTab = useMemo(() => {
    if (statsTab === 'month') return statisticsTables?.byMonth || [];
    if (statsTab === 'quarter') return statisticsTables?.byQuarter || [];
    if (statsTab === 'year') return statisticsTables?.byYear || [];
    return [];
  }, [statsTab, statisticsTables]);

  const timeTableTotals = useMemo(() => {
    return timeRowsForCurrentTab.reduce(
      (acc, r) => {
        acc.totalOrders += Number(r.totalOrders || 0);
        acc.completedOrders += Number(r.completedOrders || 0);
        acc.cancelledOrders += Number(r.cancelledOrders || 0);
        acc.subtotalAmount += Number(r.subtotalAmount || 0);
        acc.discountAmount += Number(r.discountAmount || 0);
        acc.allOrdersAmount += Number(r.allOrdersAmount ?? r.totalAmount ?? 0);
        acc.completedAmount += Number(r.completedAmount ?? r.totalAmount ?? 0);
        return acc;
      },
      {
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        subtotalAmount: 0,
        discountAmount: 0,
        allOrdersAmount: 0,
        completedAmount: 0,
      }
    );
  }, [timeRowsForCurrentTab]);

  const employeeTableTotals = useMemo(() => {
    return filteredEmployeesStats.reduce(
      (acc, r) => {
        acc.totalOrders += Number(r.totalOrders || 0);
        acc.completedOrders += Number(r.completedOrders || 0);
        acc.cancelledOrders += Number(r.cancelledOrders || 0);
        acc.discountAmount += Number(r.discountAmount || 0);
        acc.totalOrderAmount += Number(r.totalOrderAmount ?? r.totalAmount ?? 0);
        acc.completedAmount += Number(r.completedAmount || 0);
        return acc;
      },
      {
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        discountAmount: 0,
        totalOrderAmount: 0,
        completedAmount: 0,
      }
    );
  }, [filteredEmployeesStats]);

  const productTableTotals = useMemo(() => {
    return filteredProductsStats.reduce(
      (acc, r) => {
        acc.orderCount += Number(r.orderCount || 0);
        acc.allQuantity += Number(r.allQuantity ?? r.totalQuantity ?? 0);
        acc.totalQuantity += Number(r.totalQuantity || 0);
        acc.allGrossAmount += Number(r.allGrossAmount ?? r.totalLineAmount ?? 0);
        acc.netAmount += Number(r.netAmount ?? r.grossAmount ?? r.completedLineAmount ?? 0);
        return acc;
      },
      {
        orderCount: 0,
        allQuantity: 0,
        totalQuantity: 0,
        allGrossAmount: 0,
        netAmount: 0,
      }
    );
  }, [filteredProductsStats]);

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            Phân Tích Sàn Giao Dịch &amp; Tài Chính
            <Badge variant="outline" className="text-xs font-normal border-indigo-200 text-indigo-700 bg-indigo-50 dark:bg-indigo-950 dark:text-indigo-300">
              Admin Portal
            </Badge>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Phân tích đa chu kỳ theo Tuần, Tháng, Quý, Năm • Bảng thống kê hóa đơn theo Thời gian, Nhân viên, Sản phẩm
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button 
            variant="outline" 
            onClick={fetchAnalytics}
            className="flex items-center gap-2 text-slate-600 dark:text-slate-300 shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>

          <Button 
            onClick={openConfigModal}
            className="flex items-center gap-2 bg-gradient-to-r from-[#1A3A2C] to-[#2A5C4A] hover:from-[#234B3A] hover:to-[#35755B] text-white border border-[#C9A84C]/30 shadow-sm"
          >
            <Sliders className="w-4 h-4 text-[#C9A84C]" />
            Cấu hình Phí &amp; Thuế Sàn
          </Button>
        </div>
      </div>

      {/* Period Selector Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Kỳ phân tích:
          </span>
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
            {[
              { id: 'all', label: 'Toàn Bộ' },
              { id: 'custom', label: 'Tùy Chọn Ngày' },
              { id: 'year', label: 'Theo Năm' },
              { id: 'quarter', label: 'Theo Quý' },
              { id: 'month', label: 'Theo Tháng' },
              { id: 'week', label: 'Theo Tuần' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  period === p.id
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Period Dropdowns & Custom Date Inputs */}
        <div className="flex flex-wrap items-center gap-3">
          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500 font-medium">Từ:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500 font-medium">Đến:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* Quick dynamic preset buttons */}
              <div className="flex flex-wrap items-center gap-1 border-l border-slate-200 dark:border-slate-700 pl-2">
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    const from = new Date(today);
                    from.setDate(today.getDate() - 6);
                    setStartDate(toDateInputStr(from));
                    setEndDate(toDateInputStr(today));
                    setPeriod('custom');
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 font-medium transition"
                >
                  7 ngày qua
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    const from = new Date(today);
                    from.setDate(today.getDate() - 29);
                    setStartDate(toDateInputStr(from));
                    setEndDate(toDateInputStr(today));
                    setPeriod('custom');
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 font-medium transition"
                >
                  30 ngày qua
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
                    setStartDate(toDateInputStr(firstOfMonth));
                    setEndDate(toDateInputStr(today));
                    setPeriod('custom');
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 font-medium transition"
                >
                  Tháng này
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    const firstOfYear = new Date(today.getFullYear(), 0, 1);
                    setStartDate(toDateInputStr(firstOfYear));
                    setEndDate(toDateInputStr(today));
                    setPeriod('custom');
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 font-medium transition"
                >
                  Năm nay
                </button>
                <button
                  type="button"
                  onClick={() => setPeriod('all')}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 font-semibold transition border border-indigo-200 dark:border-indigo-800"
                >
                  Tất cả
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Năm:</span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {period === 'month' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Tháng:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          {period === 'quarter' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Quý:</span>
              <select
                value={selectedQuarter}
                onChange={(e) => setSelectedQuarter(Number(e.target.value))}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value={1}>Quý 1 (T1 - T3)</option>
                <option value={2}>Quý 2 (T4 - T6)</option>
                <option value={3}>Quý 3 (T7 - T9)</option>
                <option value={4}>Quý 4 (T10 - T12)</option>
              </select>
            </div>
          )}

          <Badge variant="outline" className="border-indigo-100 bg-indigo-50/50 text-indigo-700 text-xs px-2.5 py-1">
            Đang lọc: {
              period === 'custom'
                ? `Từ ${startDate} đến ${endDate} (${summary.totalOrdersCount} đơn)`
                : period === 'year'
                ? `Cả năm ${selectedYear} (${summary.totalOrdersCount} / ${summary.totalSystemOrdersCount ?? 0} đơn toàn sàn)`
                : period === 'quarter'
                ? `Quý ${selectedQuarter}/${selectedYear} (${summary.totalOrdersCount} đơn)`
                : period === 'month'
                ? `Tháng ${selectedMonth}/${selectedYear} (${summary.totalOrdersCount} đơn)`
                : period === 'week'
                ? `Tuần gần nhất (${selectedYear})`
                : `Toàn bộ thời gian (${summary.totalOrdersCount ?? 0} đơn)`
            }
          </Badge>
        </div>
      </div>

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
                    <stop offset="5%" stopColor="#2A5C4A" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#2A5C4A" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorCashIn" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C9A84C" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#C9A84C" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorTax" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.4} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} dy={10} />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#64748b', fontSize: 11 }} 
                  dx={-10} 
                  tickFormatter={(val) => new Intl.NumberFormat('vi-VN', { notation: "compact", compactDisplay: "short" }).format(val)} 
                  width={65} 
                />
                <RechartsTooltip 
                  formatter={(val, name) => [formatVND(val), name]}
                  contentStyle={{ borderRadius: '10px', border: '1px solid rgba(201,168,76,0.25)', boxShadow: '0 8px 20px -4px rgb(0 0 0 / 0.12)' }} 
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
                  contentStyle={{ borderRadius: '10px', border: '1px solid rgba(201,168,76,0.25)', boxShadow: '0 8px 20px -4px rgb(0 0 0 / 0.12)' }} 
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
                    <th className="pb-2.5">Danh mục</th>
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

      {/* Admin Revenue Breakdown Banner */}
      <div className="rounded-2xl p-6 bg-gradient-to-br from-[#08130E] via-[#132A20] to-[#0E2219] text-white shadow-xl relative overflow-hidden border border-[#C9A84C]/25">
        <div className="absolute -right-8 -top-8 w-60 h-60 bg-[#2A5C4A]/25 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-8 -bottom-8 w-60 h-60 bg-[#C9A84C]/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-[#1E3B2E] gap-4">
            <div>
              <div className="flex items-center gap-2 text-[#DEC47E] text-sm font-semibold mb-1">
                <Coins className="w-4 h-4 text-[#C9A84C]" />
                <span>DOANH THU THỰC TẾ CỦA ADMIN SÀN (PLATFORM REVENUE)</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                {formatVND(summary.totalAdminRevenue)}
              </h2>
              <p className="text-xs text-[#A3B8AE] mt-1">
                {summary.vendorFeeRevenue > 0
                  ? `Doanh thu nền tảng = Phí ĐK vendor (${formatVND(summary.vendorFeeRevenue)}) + Thuế sàn ${financeConfig.commissionTaxRate}% (${formatVND(summary.orderTaxRevenue)})`
                  : `Doanh thu sàn trong kỳ = Thuế sàn ${financeConfig.commissionTaxRate}% trên đơn hoàn tất (${formatVND(summary.orderTaxRevenue)}) • Lũy kế phí ĐK toàn sàn: ${formatVND(summary.allTimeVendorFeeRevenue ?? 0)}`}
              </p>
            </div>
          </div>

          {/* 4 Pillars Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6">
            <div className="bg-white/5 backdrop-blur rounded-xl p-4 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#C5D6CE] flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#C9A84C]" />
                  Phí Đăng Ký Kinh Doanh
                </span>
                <Badge variant="outline" className="border-[#C9A84C]/40 text-[#DEC47E] text-[10px] bg-[#C9A84C]/15">
                  {formatVND(financeConfig.vendorRegistrationFee)} / shop
                </Badge>
              </div>
              <p className="text-xl font-bold text-white">{formatVND(summary.vendorFeeRevenue)}</p>
              <p className="text-xs text-[#8AA398] mt-1">
                {period === 'all'
                  ? `${summary.activeVendorsCount} vendor hoạt động đã nộp phí`
                  : `${summary.newVendorsInPeriod || 0} vendor mới trong kỳ (Lũy kế: ${summary.activeVendorsCount} shop)`}
              </p>
            </div>

            <div className="bg-white/5 backdrop-blur rounded-xl p-4 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#C5D6CE] flex items-center gap-1.5">
                  <Percent className="w-3.5 h-3.5 text-emerald-400" />
                  Thuế / Hoa Hồng Sàn
                </span>
                <Badge variant="outline" className="border-emerald-400/40 text-emerald-300 text-[10px] bg-emerald-500/10">
                  {financeConfig.commissionTaxRate}% mỗi đơn
                </Badge>
              </div>
              <p className="text-xl font-bold text-white">{formatVND(summary.orderTaxRevenue)}</p>
              <p className="text-xs text-[#8AA398] mt-1">
                Trích từ {summary.completedOrdersCount} đơn hoàn tất trong kỳ
              </p>
            </div>

            <div className="bg-white/5 backdrop-blur rounded-xl p-4 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#C5D6CE] flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-teal-400" />
                  Tổng GMV Giao Dịch
                </span>
                <Badge variant="outline" className="border-teal-400/40 text-teal-300 text-[10px] bg-teal-500/10">
                  Hàng hóa
                </Badge>
              </div>
              <p className="text-xl font-bold text-white">{formatVND(summary.totalGmv)}</p>
              <p className="text-xs text-[#8AA398] mt-1">
                Tổng giá trị đơn hàng hoàn tất trong kỳ
              </p>
            </div>

            <div className="bg-white/5 backdrop-blur rounded-xl p-4 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#C5D6CE] flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-[#DEC47E]" />
                  Thực Thu Sàn (Cash-in)
                </span>
                <Badge variant="outline" className="border-[#C9A84C]/40 text-[#DEC47E] text-[10px] bg-[#C9A84C]/15">
                  Tiền về ví sàn
                </Badge>
              </div>
              <p className="text-xl font-bold text-white">{formatVND(summary.totalCashIn)}</p>
              <p className="text-xs text-[#8AA398] mt-1">
                Online đã thanh toán + COD giao thành công
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards (5 Cards — Doanh thu Sàn đã hiển thị nổi bật tại Hero Banner) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { 
            title: 'Thu Nhập Vendor', 
            value: formatVND(summary.vendorNetRevenue), 
            sub: 'GMV trừ thuế sàn', 
            icon: Building2, 
            color: 'text-[#1A3A2C] dark:text-[#6BB392]', 
            bg: 'bg-[#EEF5F1] dark:bg-[#1A3A2C]/50' 
          },
          { 
            title: 'Tổng Sản Phẩm', 
            value: (summary.totalProductsCount || 0).toLocaleString(), 
            sub: 'Đang lưu hành trên sàn', 
            icon: Package, 
            color: 'text-[#B08A2E] dark:text-[#DEC47E]', 
            bg: 'bg-[#FBF7EC] dark:bg-[#C9A84C]/15' 
          },
          { 
            title: 'Tổng Đơn Hàng', 
            value: (summary.totalOrdersCount || 0).toLocaleString(), 
            sub: summary.totalSystemOrdersCount && summary.totalOrdersCount !== summary.totalSystemOrdersCount 
              ? `${summary.completedOrdersCount} hoàn tất / ${summary.totalSystemOrdersCount} đơn toàn sàn` 
              : `${summary.completedOrdersCount} đơn hoàn tất`, 
            icon: ShoppingBag, 
            color: 'text-[#2A5C4A] dark:text-[#579678]', 
            bg: 'bg-[#EEF5F1] dark:bg-[#2A5C4A]/30' 
          },
          { 
            title: 'Khách Hàng', 
            value: (summary.activeClientsCount || 0).toLocaleString(), 
            sub: `${summary.activeClientsCount ?? 0} hoạt động / ${summary.totalClientsCount ?? 0} tài khoản`, 
            icon: Users, 
            color: 'text-teal-700 dark:text-teal-400', 
            bg: 'bg-teal-50 dark:bg-teal-950/60' 
          },
          { 
            title: 'Tỷ Lệ Hoàn Tất', 
            value: `${summary.conversionRate}%`, 
            sub: `${summary.cancelledOrdersCount} đơn bị hủy`, 
            icon: CheckCircle2, 
            color: 'text-amber-600 dark:text-amber-400', 
            bg: 'bg-amber-100 dark:bg-amber-950/60' 
          },
        ].map((card, idx) => (
          <div key={idx} className="bg-white dark:bg-slate-900 transition-colors p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {card.title}
              </span>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${card.bg}`}>
                <card.icon className={`w-4 h-4 ${card.color}`} />
              </div>
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 leading-snug">{card.value}</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">{card.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* =====================================================================
          BẢNG THỐNG KÊ TỔNG TIỀN HÓA ĐƠN ĐA CHIỀU (YÊU CẦU ĐỒ ÁN #5 - TỐI ƯU)
          ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/40">
          <div>
            <div className="flex items-center gap-2">
              <Table2 className="w-5 h-5 text-indigo-600" />
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                Bảng Thống Kê Tổng Tiền Hóa Đơn Đa Chiều
              </h3>
              <Badge variant="outline" className="text-[11px] border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Database className="w-3 h-3 mr-1 inline" />
                Tối ưu SQL GROUP BY
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Tổng hợp trực tiếp từ CSDL theo Tháng, Quý, Năm / Các năm, theo Nhân viên phụ trách, và theo Sản phẩm
            </p>
          </div>

          {/* 5 Tabs Selector */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {[
              { id: 'month', label: `Theo Tháng (${selectedYear})` },
              { id: 'quarter', label: `Theo Quý (${selectedYear})` },
              { id: 'year', label: 'Theo Năm / Các năm' },
              { id: 'employee', label: `Theo Nhân viên (${statisticsTables?.byEmployee?.length || 0})` },
              { id: 'product', label: `Theo Sản phẩm (${statisticsTables?.byProduct?.length || 0})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatsTab(tab.id);
                  setStatsQuickFilter('');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  statsTab === tab.id
                    ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sub-toolbar for quick client-side filter when on Employee or Product tab */}
        {(statsTab === 'employee' || statsTab === 'product') && (
          <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {statsTab === 'employee' ? (
                <span>
                  Thống kê tổng tiền hóa đơn theo từng <strong>Nhân viên phụ trách</strong> (kết hợp từ bảng <code className="font-mono text-indigo-600">Shipment.carrierId</code> &amp; <code className="font-mono text-indigo-600">OrderStatusHistory.employeeId</code>, mỗi hóa đơn tính 1 lần/NV).
                </span>
              ) : (
                <span>
                  Thống kê tổng thành tiền và số lượng bán theo từng <strong>Sản phẩm</strong> (nhóm trực tiếp từ bảng <code className="font-mono text-indigo-600">OrderDetail</code>).
                </span>
              )}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={statsQuickFilter}
                onChange={(e) => setStatsQuickFilter(e.target.value)}
                placeholder={
                  statsTab === 'employee'
                    ? 'Lọc nhanh tên NV, mã NV, phòng ban...'
                    : 'Lọc nhanh tên SP, danh mục, gian hàng...'
                }
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>
        )}

        {/* Table Content */}
        <div className="overflow-x-auto">
          {(statsTab === 'month' || statsTab === 'quarter' || statsTab === 'year') && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">
                    {statsTab === 'month'
                      ? `Tháng (Năm ${selectedYear})`
                      : statsTab === 'quarter'
                      ? `Quý (Năm ${selectedYear})`
                      : 'Năm'}
                  </th>
                  <th className="px-4 py-3 text-center">Tổng số HĐ</th>
                  <th className="px-4 py-3 text-center">HĐ Hoàn tất</th>
                  <th className="px-4 py-3 text-center">HĐ Đã hủy</th>
                  <th className="px-4 py-3 text-right">Tổng Tạm tính</th>
                  <th className="px-4 py-3 text-right">Giảm giá KM (Voucher)</th>
                  <th className="px-4 py-3 text-right">Tổng tiền tất cả HĐ</th>
                  <th className="px-4 py-3 text-right">Tổng tiền HĐ hoàn tất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {timeRowsForCurrentTab.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      Chưa có dữ liệu thống kê cho kỳ đã chọn.
                    </td>
                  </tr>
                ) : (
                  timeRowsForCurrentTab.map((row, idx) => (
                    <tr key={row.month || row.quarter || row.year || row.key || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">
                        {row.label || row.period}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-slate-700 dark:text-slate-200">
                        {Number(row.totalOrders || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-emerald-600">
                        {Number(row.completedOrders || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-rose-500">
                        {Number(row.cancelledOrders || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                        {formatVND(row.subtotalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-600 font-medium">
                        {Number(row.discountAmount) > 0 ? `-${formatVND(row.discountAmount)}` : formatVND(0)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                        {formatVND(row.allOrdersAmount ?? row.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400">
                        {formatVND(row.completedAmount ?? row.totalAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {timeRowsForCurrentTab.length > 0 && (
                <tfoot className="bg-indigo-50/70 dark:bg-indigo-950/40 border-t-2 border-indigo-200 dark:border-indigo-800 font-bold text-slate-800 dark:text-slate-100">
                  <tr>
                    <td className="px-4 py-3 uppercase text-indigo-700 dark:text-indigo-300">
                      {statsTab === 'month'
                        ? `TỔNG CỘNG 12 THÁNG (${selectedYear})`
                        : statsTab === 'quarter'
                        ? `TỔNG CỘNG 4 QUÝ (${selectedYear})`
                        : 'TỔNG CỘNG TẤT CẢ CÁC NĂM'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {timeTableTotals.totalOrders.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center text-emerald-600">
                      {timeTableTotals.completedOrders.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center text-rose-500">
                      {timeTableTotals.cancelledOrders.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatVND(timeTableTotals.subtotalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-600">
                      -{formatVND(timeTableTotals.discountAmount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatVND(timeTableTotals.allOrdersAmount)}
                    </td>
                    <td className="px-4 py-3 text-right text-indigo-600 dark:text-indigo-400 text-sm">
                      {formatVND(timeTableTotals.completedAmount)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {statsTab === 'employee' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 w-12 text-center">STT</th>
                  <th className="px-4 py-3">Nhân viên phụ trách</th>
                  <th className="px-4 py-3">Phòng ban</th>
                  <th className="px-4 py-3 text-center">Số HĐ phụ trách</th>
                  <th className="px-4 py-3 text-center">HĐ Hoàn tất</th>
                  <th className="px-4 py-3 text-center">HĐ Đã hủy</th>
                  <th className="px-4 py-3 text-right">Tổng KM trên HĐ</th>
                  <th className="px-4 py-3 text-right">Tổng tiền tất cả HĐ</th>
                  <th className="px-4 py-3 text-right">Tổng tiền HĐ hoàn tất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEmployeesStats.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Không tìm thấy nhân viên phù hợp trong bảng thống kê.
                    </td>
                  </tr>
                ) : (
                  filteredEmployeesStats.map((emp, idx) => (
                    <tr key={emp.employeeId || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3 text-center font-mono text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {emp.fullName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Mã NV: {emp.employeeCode}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="text-[11px]">
                          {emp.department}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-slate-700 dark:text-slate-200">
                        {Number(emp.totalOrders || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-emerald-600">
                        {Number(emp.completedOrders || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-rose-500">
                        {Number(emp.cancelledOrders || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-600">
                        {Number(emp.discountAmount) > 0 ? `-${formatVND(emp.discountAmount)}` : formatVND(0)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                        {formatVND(emp.totalOrderAmount ?? emp.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400">
                        {formatVND(emp.completedAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredEmployeesStats.length > 0 && (
                <tfoot className="bg-indigo-50/70 dark:bg-indigo-950/40 border-t-2 border-indigo-200 dark:border-indigo-800 font-bold text-slate-800 dark:text-slate-100">
                  <tr>
                    <td colSpan={3} className="px-4 py-3 uppercase text-indigo-700 dark:text-indigo-300">
                      TỔNG CỘNG ({filteredEmployeesStats.length} NHÂN VIÊN)
                    </td>
                    <td className="px-4 py-3 text-center">
                      {employeeTableTotals.totalOrders.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center text-emerald-600">
                      {employeeTableTotals.completedOrders.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center text-rose-500">
                      {employeeTableTotals.cancelledOrders.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-600">
                      -{formatVND(employeeTableTotals.discountAmount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatVND(employeeTableTotals.totalOrderAmount)}
                    </td>
                    <td className="px-4 py-3 text-right text-indigo-600 dark:text-indigo-400 text-sm">
                      {formatVND(employeeTableTotals.completedAmount)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {statsTab === 'product' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 w-12 text-center">STT</th>
                  <th className="px-4 py-3">Sản phẩm</th>
                  <th className="px-4 py-3">Danh mục</th>
                  <th className="px-4 py-3">Gian hàng (Vendor)</th>
                  <th className="px-4 py-3 text-center">Số HĐ chứa SP</th>
                  <th className="px-4 py-3 text-center">Tổng SL bán</th>
                  <th className="px-4 py-3 text-right">Đơn giá TB</th>
                  <th className="px-4 py-3 text-right">Tổng tiền tất cả HĐ</th>
                  <th className="px-4 py-3 text-right">Tổng tiền HĐ hoàn tất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProductsStats.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Không tìm thấy sản phẩm phù hợp trong bảng thống kê.
                    </td>
                  </tr>
                ) : (
                  filteredProductsStats.map((prod, idx) => (
                    <tr key={prod.productId || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3 text-center font-mono text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100 max-w-xs truncate">
                        {prod.productName}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="text-[11px]">
                          {prod.categoryName}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {prod.vendorName}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-200">
                        {Number(prod.orderCount || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-[#2A5C4A] dark:text-[#6BB392]">
                        {Number(prod.totalQuantity || prod.allQuantity || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                        {formatVND(prod.unitPrice ?? prod.unitPriceAvg)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                        {formatVND(prod.allGrossAmount ?? prod.totalLineAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400">
                        {formatVND(prod.netAmount ?? prod.grossAmount ?? prod.completedLineAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredProductsStats.length > 0 && (
                <tfoot className="bg-indigo-50/70 dark:bg-indigo-950/40 border-t-2 border-indigo-200 dark:border-indigo-800 font-bold text-slate-800 dark:text-slate-100">
                  <tr>
                    <td colSpan={4} className="px-4 py-3 uppercase text-indigo-700 dark:text-indigo-300">
                      TỔNG CỘNG ({filteredProductsStats.length} SẢN PHẨM)
                    </td>
                    <td className="px-4 py-3 text-center">
                      {productTableTotals.orderCount.toLocaleString()} lượt HĐ
                    </td>
                    <td className="px-4 py-3 text-center text-[#2A5C4A] dark:text-[#6BB392]">
                      {productTableTotals.totalQuantity.toLocaleString()} SP
                    </td>
                    <td className="px-4 py-3 text-right text-slate-400">—</td>
                    <td className="px-4 py-3 text-right">
                      {formatVND(productTableTotals.allGrossAmount)}
                    </td>
                    <td className="px-4 py-3 text-right text-indigo-600 dark:text-indigo-400 text-sm">
                      {formatVND(productTableTotals.netAmount)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}
        </div>
      </div>

      {/* Modal Tùy chỉnh Phí Đăng ký & Thuế Sàn */}
      <Modal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        title="Cấu hình Doanh Thu Sàn (Phí Đăng Ký & Thuế Hoa Hồng)"
        maxWidth="max-w-lg"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetDefault}
              className="text-slate-500 hover:text-slate-700"
            >
              Khôi phục mặc định
            </Button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsConfigOpen(false)}
              >
                Hủy
              </Button>
              <Button
                size="sm"
                onClick={handleSaveConfig}
                className="bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white"
              >
                Lưu cấu hình
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {configSuccessMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              {configSuccessMsg}
            </div>
          )}

          <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/40 rounded-xl text-xs text-indigo-800 dark:text-indigo-300">
            <p className="font-semibold mb-1 flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-indigo-600" />
              Công thức doanh thu sàn Admin:
            </p>
            <p>
              <strong>Doanh thu Admin</strong> = (Số Vendor × Phí Đăng Ký) + (Tổng GMV Đơn Thành Công × % Thuế Sàn)
            </p>
          </div>

          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-600" />
              Quy tắc tính lũy tiến (Timeline Logic):
            </p>
            <p>
              Khi điều chỉnh mức phí hoặc thuế sàn, hệ thống <strong>chỉ áp dụng cho các đơn hàng và đối tác mới phát sinh từ thời điểm này trở đi</strong>. Doanh thu và thuế của các đơn hàng trong quá khứ được bảo lưu và giữ nguyên hoàn toàn.
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Phí Đăng Ký Kinh Doanh Của Vendor (VNĐ / Shop)
            </label>
            <p className="text-xs text-slate-500 mb-2">
              Khoản phí cố định mỗi Vendor phải đóng để đăng ký mở gian hàng và duy trì kinh doanh trên sàn.
            </p>
            <Input
              type="number"
              min="0"
              step="100000"
              value={tempFee}
              onChange={(e) => setTempFee(e.target.value)}
              placeholder="VD: 2000000"
            />
            <p className="text-xs text-indigo-600 font-medium mt-1">
              Xem trước: {formatVND(Number(tempFee) || 0)}
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tỷ Lệ Thuế / Hoa Hồng Sàn Trên Mỗi Đơn Hàng (%)
            </label>
            <p className="text-xs text-slate-500 mb-2">
              Phần trăm thuế mà sàn trích thu trên giá trị mỗi đơn hàng hoàn tất của vendor (mặc định 8%).
            </p>
            <div className="relative">
              <Input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={tempRate}
                onChange={(e) => setTempRate(e.target.value)}
                placeholder="VD: 8"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                %
              </span>
            </div>
          </div>

          {/* Live Preview Box */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-slate-900/50 space-y-2">
            <h4 className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
              Dự phóng Doanh thu sàn với {summary.activeVendorsCount} Vendor hiện tại:
            </h4>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>Thu từ phí đăng ký ({summary.activeVendorsCount} vendor):</span>
              <strong className="text-slate-800 dark:text-slate-100">{formatVND(summary.activeVendorsCount * (Number(tempFee) || 0))}</strong>
            </div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>Thu từ thuế {tempRate}% trên GMV ({formatVND(summary.totalGmv)}):</span>
              <strong className="text-slate-800 dark:text-slate-100">{formatVND((summary.totalGmv * (Number(tempRate) || 0)) / 100)}</strong>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-sm">
              <strong className="text-indigo-600">Tổng doanh thu dự kiến:</strong>
              <strong className="text-indigo-600">
                {formatVND(
                  summary.activeVendorsCount * (Number(tempFee) || 0) +
                  (summary.totalGmv * (Number(tempRate) || 0)) / 100
                )}
              </strong>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
