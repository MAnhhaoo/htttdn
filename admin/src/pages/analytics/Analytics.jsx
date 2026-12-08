import { useState, useEffect, useMemo, useCallback } from 'react';
import { BarChart3, Trophy, Table2, Loader2 } from 'lucide-react';
import { reportsApi, excelApi, downloadBlobResponse } from '../../api';
import { useToast } from '../../components/ui';
import { printAnalyticsReportPdf } from '@shared/utils/printPdfUtil';
import TopRankingCharts from './TopRankingCharts';
import AnalyticsHeaderBar from './components/AnalyticsHeaderBar';
import AnalyticsRevenueCharts from './components/AnalyticsRevenueCharts';
import AnalyticsKpiGrid from './components/AnalyticsKpiGrid';
import AnalyticsPeriodTables from './components/AnalyticsPeriodTables';
import AnalyticsFinanceModal from './components/AnalyticsFinanceModal';

const DEFAULT_FINANCE_CONFIG = {
  vendorRegistrationFee: 2000000,
  commissionTaxRate: 8,
};

const STORAGE_KEY = 'admin_platform_finance_config';

function toDateInputStr(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function Analytics() {
  const { toast } = useToast();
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

  // Cấu hình tài chính (Phí đăng ký & Thuế hoa hồng)
  const [financeConfig, setFinanceConfig] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Fallback to default config silently
    }
    return DEFAULT_FINANCE_CONFIG;
  });
  const [financeConfigReady, setFinanceConfigReady] = useState(false);

  // Modal cấu hình
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [tempFee, setTempFee] = useState(financeConfig.vendorRegistrationFee);
  const [tempRate, setTempRate] = useState(financeConfig.commissionTaxRate);
  const [configSuccessMsg, setConfigSuccessMsg] = useState('');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeSection, setActiveSection] = useState('overview'); // 'overview' | 'rankings' | 'tables'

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

  const requestKey = `${period}|${selectedYear}|${selectedMonth}|${selectedQuarter}|${startDate}|${endDate}|${financeConfig.vendorRegistrationFee}|${financeConfig.commissionTaxRate}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = !financeConfigReady || loadedKey !== requestKey;

  const fetchAnalytics = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    reportsApi
      .getFinanceConfig()
      .then((res) => {
        if (!active) return;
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
      .catch(() => {})
      .finally(() => {
        if (active) setFinanceConfigReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!financeConfigReady) return;
    let active = true;
    reportsApi
      .getAnalytics({
        period,
        year: selectedYear,
        month: selectedMonth,
        quarter: selectedQuarter,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        vendorRegistrationFee: financeConfig.vendorRegistrationFee,
        commissionTaxRate: financeConfig.commissionTaxRate,
      })
      .then((res) => {
        if (!active) return;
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
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Không thể tải dữ liệu thống kê');
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [
    financeConfigReady,
    period,
    selectedYear,
    selectedMonth,
    selectedQuarter,
    startDate,
    endDate,
    financeConfig,
    requestKey,
    toast,
  ]);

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
      toast.success('Đã lưu cấu hình phí & thuế sàn thành công');
      setTimeout(() => {
        setConfigSuccessMsg('');
        setIsConfigOpen(false);
        fetchAnalytics();
      }, 1200);
    } catch {
      // Fallback local update
      setFinanceConfig(newConfig);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));
      setConfigSuccessMsg('Đã lưu cấu hình cục bộ!');
      toast.warning('Không thể đồng bộ lên máy chủ, đã lưu cấu hình cục bộ');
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

  const handleExportExcel = async () => {
    try {
      setExportingExcel(true);
      const res = await excelApi.exportAnalytics({
        period,
        year: selectedYear,
        month: selectedMonth,
        quarter: selectedQuarter,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
      });
      await downloadBlobResponse(res, `MIVA_ThongKe_${selectedYear}.xlsx`);
      toast.success('Đã xuất file Excel thống kê thành công');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Xuất Excel thống kê thất bại');
    } finally {
      setExportingExcel(false);
    }
  };

  const {
    summary,
    chartData,
    topVendors,
    topProducts = [],
    topProductsByRevenue = [],
    topCustomersBySpend = [],
    topCustomersByPurchase = [],
    statisticsTables,
  } = analyticsData;

  return (
    <div className="space-y-6 pb-10">
      <AnalyticsHeaderBar
        loading={loading}
        exportingExcel={exportingExcel}
        onExportExcel={handleExportExcel}
        onPrintPdf={() => printAnalyticsReportPdf(analyticsData, { onBlocked: (m) => toast.warning(m) })}
        onRefresh={fetchAnalytics}
        onOpenConfig={openConfigModal}
        period={period}
        onPeriodChange={setPeriod}
        startDate={startDate}
        onStartDateChange={setStartDate}
        endDate={endDate}
        onEndDateChange={setEndDate}
        selectedYear={selectedYear}
        onSelectedYearChange={setSelectedYear}
        selectedMonth={selectedMonth}
        onSelectedMonthChange={setSelectedMonth}
        selectedQuarter={selectedQuarter}
        onSelectedQuarterChange={setSelectedQuarter}
        availableYears={availableYears}
        summary={summary}
      />

      {/* Sub-navigation: 3 clean focused sections (no duplicate blocks or endless scrolling) */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 shadow-sm">
        {[
          { id: 'overview', label: 'Tổng quan Tài chính', icon: BarChart3 },
          { id: 'rankings', label: `Xếp hạng Top 5 / Top 10 & Quý (${selectedYear})`, icon: Trophy },
          { id: 'tables', label: 'Bảng Thống kê Đa chiều', icon: Table2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="relative">
        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-10 bg-[#F4F5F3]/75 dark:bg-[#0B110E]/75 backdrop-blur-[1px] rounded-xl flex items-start justify-center pt-20"
          >
            <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Loader2 className="w-4 h-4 animate-spin text-[#1A3A2C] dark:text-[#DEC47E]" />
              <span>Đang tải dữ liệu thống kê...</span>
            </div>
          </div>
        )}

        <div className={loading ? 'opacity-60 pointer-events-none transition-opacity' : 'transition-opacity'}>
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <AnalyticsKpiGrid
                summary={summary}
                financeConfig={financeConfig}
                period={period}
              />

              <AnalyticsRevenueCharts
                period={period}
                startDate={startDate}
                endDate={endDate}
                financeConfig={financeConfig}
                chartData={chartData}
              />
            </div>
          )}

          {activeSection === 'rankings' && (
            <TopRankingCharts
              year={selectedYear}
              financeConfig={financeConfig}
              topProducts={topProducts}
              topProductsByRevenue={topProductsByRevenue}
              topVendors={topVendors}
              topCustomersBySpend={topCustomersBySpend}
              topCustomersByPurchase={topCustomersByPurchase}
            />
          )}

          {activeSection === 'tables' && (
            <AnalyticsPeriodTables
              selectedYear={selectedYear}
              statisticsTables={statisticsTables}
            />
          )}
        </div>
      </div>

      <AnalyticsFinanceModal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        tempFee={tempFee}
        onTempFeeChange={setTempFee}
        tempRate={tempRate}
        onTempRateChange={setTempRate}
        configSuccessMsg={configSuccessMsg}
        onResetDefault={handleResetDefault}
        onSaveConfig={handleSaveConfig}
        summary={summary}
      />
    </div>
  );
}
