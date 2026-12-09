import { useState, useEffect, useMemo, useCallback } from 'react';
import { reportsApi, excelApi, downloadBlobResponse } from '../../api';
import { useToast } from '../../components/ui';
import { printAnalyticsReportPdf } from '@shared/utils/printPdfUtil';
import TopRankingCharts from './TopRankingCharts';
import AnalyticsHeaderBar from './components/AnalyticsHeaderBar';
import AnalyticsRevenueCharts from './components/AnalyticsRevenueCharts';
import AnalyticsKpiGrid from './components/AnalyticsKpiGrid';
import AnalyticsPeriodTables from './components/AnalyticsPeriodTables';
import AnalyticsProductQuarterlyView from './components/AnalyticsProductQuarterlyView';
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

  // Report sub-tab: 'revenue' | 'time' | 'employee' | 'products' | 'rankings'
  const [activeReportTab, setActiveReportTab] = useState('revenue');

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
        month: period === 'month' ? selectedMonth : undefined,
        quarter: period === 'quarter' ? selectedQuarter : undefined,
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
        month: period === 'month' ? selectedMonth : undefined,
        quarter: period === 'quarter' ? selectedQuarter : undefined,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        vendorRegistrationFee: financeConfig.vendorRegistrationFee,
        commissionTaxRate: financeConfig.commissionTaxRate,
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
    top5ProductsByQuarter,
    statisticsTables,
  } = analyticsData;

  return (
    <div className="space-y-4 pb-8">
      <AnalyticsHeaderBar
        activeReportTab={activeReportTab}
        onReportTabChange={setActiveReportTab}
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

      {activeReportTab === 'revenue' && (
        <>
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
            topVendors={topVendors}
            topProducts={topProducts}
          />
        </>
      )}

      {activeReportTab === 'time' && (
        <>
          <AnalyticsKpiGrid
            summary={summary}
            financeConfig={financeConfig}
            period={period}
          />
          <AnalyticsPeriodTables
            selectedYear={selectedYear}
            statisticsTables={statisticsTables}
            lockedMode="time"
          />
        </>
      )}

      {activeReportTab === 'employee' && (
        <AnalyticsPeriodTables
          selectedYear={selectedYear}
          statisticsTables={statisticsTables}
          lockedMode="employee"
        />
      )}

      {activeReportTab === 'products' && (
        <AnalyticsProductQuarterlyView
          year={selectedYear}
          activeFilterLabel={summary?.activeFilterLabel}
          top5ProductsByQuarter={top5ProductsByQuarter}
          byProduct={statisticsTables?.byProduct || []}
        />
      )}

      {activeReportTab === 'rankings' && (
        <TopRankingCharts
          year={selectedYear}
          topProducts={topProducts}
          topProductsByRevenue={topProductsByRevenue}
          topVendors={topVendors}
          topCustomersBySpend={topCustomersBySpend}
          topCustomersByPurchase={topCustomersByPurchase}
          top5ProductsByQuarter={top5ProductsByQuarter}
        />
      )}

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
