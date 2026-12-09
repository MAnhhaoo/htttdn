import { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Loader2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  RefreshCw,
  Package,
  X,
  SlidersHorizontal,
  FileSpreadsheet,
  ChevronDown,
  CheckCheck,
} from 'lucide-react';
import { ordersApi, employeesApi, excelApi, downloadBlobResponse } from '../../api';
import { printInvoicePdf } from '@shared/utils/printPdfUtil';
import { formatCurrency } from '../../utils/formatHelpers';
import {
  computeBatchOrderFinancials,
  extractOrderEmployees,
  formatShortOrderCode,
  getOrderStatusBadgeVariant,
  getOrderStatusLabel,
  groupOrdersByCheckoutBatch,
} from '../../utils/orderHelpers';
import { usePaginatedCacheList } from '../../hooks/usePaginatedCacheList';
import { Badge, Button, Select, useToast, useConfirm } from '../../components/ui';
import OrderDetailModal from './OrderDetailModal';

function formatCompactDateTime(dateInput) {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${min}`;
}

function getPaymentMethodLabel(order) {
  const method = order?.payment?.method || order?.paymentMethod || 'cod';
  if (method === 'momo') return 'Ví MoMo';
  if (method === 'vnpay') return 'VNPay';
  if (method === 'bank_transfer') return 'Chuyển khoản';
  return 'Tiền mặt (COD)';
}

export default function OrderManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [statusFilter, setStatusFilter] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('desc');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [minTotal, setMinTotal] = useState('');
  const [maxTotal, setMaxTotal] = useState('');
  const [hasDiscountOnly, setHasDiscountOnly] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [employeeList, setEmployeeList] = useState([]);

  useEffect(() => {
    employeesApi
      .getEmployees({ itemPerPage: 100 })
      .then((res) => {
        const list = res?.data?.list || res?.list || (Array.isArray(res) ? res : []);
        setEmployeeList(list);
      })
      .catch(() => {});
  }, []);

  const employeeOptions = useMemo(() => {
    return employeeList.map((emp) => ({
      value: emp.id,
      label: `${emp.fullName} (${emp.employeeCode || 'NV'}) - ${emp.department || 'Nhân viên'}`,
    }));
  }, [employeeList]);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedBatchIds, setSelectedBatchIds] = useState([]);
  const [bulkApproving, setBulkApproving] = useState(false);

  const extraParams = useMemo(
    () => ({
      sortOrder,
      groupByBatch: true,
      ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      ...(employeeFilter !== 'all' ? { employeeId: employeeFilter } : {}),
      ...(paymentFilter !== 'all' ? { paymentMethod: paymentFilter } : {}),
      ...(fromDate ? { fromDate } : {}),
      ...(toDate ? { toDate } : {}),
      ...(minTotal !== '' ? { minTotal } : {}),
      ...(maxTotal !== '' ? { maxTotal } : {}),
      ...(hasDiscountOnly ? { hasDiscount: true } : {}),
    }),
    [statusFilter, employeeFilter, sortOrder, paymentFilter, fromDate, toDate, minTotal, maxTotal, hasDiscountOnly],
  );

  // [YÊU CẦU 3 & 4 - ĐỌC DANH SÁCH HÓA ĐƠN & TÁI SỬ DỤNG BỘ NHỚ ĐỆM DÙNG CHUNG]:
  const {
    list: orders,
    search,
    setSearch,
    loading,
    page,
    setPage,
    totalPages,
    totalItems,
    reusedFromCache,
    fetchList: fetchOrders,
    handleResetAndReuseList: resetPaginatedList,
  } = usePaginatedCacheList({
    fetcher: ordersApi.getOrders,
    itemsPerPage: 10,
    extraParams,
    isDefaultExtraParams:
      statusFilter === 'all' &&
      employeeFilter === 'all' &&
      sortOrder === 'desc' &&
      paymentFilter === 'all' &&
      !fromDate &&
      !toDate &&
      minTotal === '' &&
      maxTotal === '' &&
      !hasDiscountOnly,
    realtimeEvent: 'miva:orders',
  });

  const handleResetAndReuseList = () => {
    resetPaginatedList(() => {
      setStatusFilter('all');
      setEmployeeFilter('all');
      setSortOrder('desc');
      setPaymentFilter('all');
      setFromDate('');
      setToDate('');
      setMinTotal('');
      setMaxTotal('');
      setHasDiscountOnly(false);
    });
  };

  const handleExportOrdersExcel = async () => {
    try {
      setExportingExcel(true);
      const res = await excelApi.exportOrders({
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
        ...(paymentFilter !== 'all' ? { paymentMethod: paymentFilter } : {}),
        ...(fromDate ? { fromDate } : {}),
        ...(toDate ? { toDate } : {}),
      });
      await downloadBlobResponse(res, 'MIVA_HoaDon_ChiTiet.xlsx');
      toast.success('Đã xuất file Excel hóa đơn thành công');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Xuất Excel hóa đơn thất bại');
    } finally {
      setExportingExcel(false);
    }
  };

  // Gộp các đơn hàng cùng 1 lượt checkout của cùng khách hàng thành 1 dòng hiển thị
  const groupedOrders = useMemo(() => groupOrdersByCheckoutBatch(orders), [orders]);

  // Các hóa đơn trên trang hiện tại có ít nhất 1 đơn con đang "Chờ xác nhận" (pending)
  const pendingBatchesOnPage = useMemo(
    () =>
      groupedOrders.filter((batch) =>
        (batch.subOrders || [batch]).some((so) => so.status === 'pending'),
      ),
    [groupedOrders],
  );

  // Chỉ giữ lại các batchId đang tồn tại trên trang hiện tại và vẫn còn đơn chờ duyệt
  const activeSelectedBatchIds = useMemo(() => {
    const validSet = new Set(pendingBatchesOnPage.map((b) => b.id));
    return selectedBatchIds.filter((id) => validSet.has(id));
  }, [selectedBatchIds, pendingBatchesOnPage]);

  const selectedPendingOrderIds = useMemo(() => {
    const selectedSet = new Set(activeSelectedBatchIds);
    const ids = [];
    for (const batch of pendingBatchesOnPage) {
      if (!selectedSet.has(batch.id)) continue;
      for (const so of batch.subOrders || [batch]) {
        if (so.status === 'pending') ids.push(so.id);
      }
    }
    return ids;
  }, [activeSelectedBatchIds, pendingBatchesOnPage]);

  const allPendingSelected =
    pendingBatchesOnPage.length > 0 &&
    activeSelectedBatchIds.length === pendingBatchesOnPage.length;

  const toggleSelectBatch = (batchId) => {
    setSelectedBatchIds((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId],
    );
  };

  const toggleSelectAllPendingOnPage = () => {
    if (allPendingSelected) {
      setSelectedBatchIds([]);
    } else {
      setSelectedBatchIds(pendingBatchesOnPage.map((b) => b.id));
    }
  };

  // Mặc định hiển thị đơn đầu tiên ở Sub panel cho giao diện Main-Sub luôn đầy đặn, gọn gàng
  const activeOrder = useMemo(() => {
    if (selectedOrder) {
      const freshMatch = groupedOrders.find((o) => o.id === selectedOrder.id);
      if (freshMatch) {
        const userName =
          freshMatch.client?.fullName || freshMatch.receiverName || freshMatch.user?.fullName || 'Khách hàng';
        return { ...freshMatch, userName };
      }
      return selectedOrder;
    }
    const first = groupedOrders[0];
    if (!first) return null;
    const userName = first.client?.fullName || first.receiverName || first.user?.fullName || 'Khách hàng';
    return { ...first, userName };
  }, [selectedOrder, groupedOrders]);

  const handleStatusChange = async (orderId, newStatus, note) => {
    try {
      await ordersApi.updateOrderStatus(orderId, newStatus, note);
      await fetchOrders(true);
      setSelectedOrder((prev) => {
        const base = prev || activeOrder;
        if (!base) return null;
        const updatedSubs = (base.subOrders || [base]).map((so) =>
          so.id === orderId ? { ...so, status: newStatus } : so,
        );
        return {
          ...base,
          status: base.id === orderId ? newStatus : base.status,
          subOrders: updatedSubs,
        };
      });
      toast.success('Đã cập nhật trạng thái đơn hàng');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cập nhật trạng thái đơn hàng thất bại');
    }
  };

  const handleBulkApprove = async (orderIds) => {
    const uniqueIds = [...new Set((orderIds || []).filter(Boolean))];
    if (uniqueIds.length === 0 || bulkApproving) return;

    const ok = await confirm(
      uniqueIds.length === 1
        ? 'Bạn có chắc muốn duyệt đơn hàng đang chờ xác nhận này?'
        : `Bạn có chắc muốn duyệt cùng lúc ${uniqueIds.length} đơn hàng đang chờ xác nhận?`,
    );
    if (!ok) return;

    setBulkApproving(true);
    const succeededIds = [];
    const failedErrors = [];

    try {
      for (const id of uniqueIds) {
        try {
          await ordersApi.updateOrderStatus(id, 'confirmed', 'Admin duyệt đơn hàng');
          succeededIds.push(id);
        } catch (err) {
          failedErrors.push(err?.response?.data?.message || err?.message || 'Lỗi duyệt đơn');
        }
      }

      if (succeededIds.length > 0) {
        const okSet = new Set(succeededIds);
        await fetchOrders(true);
        setSelectedOrder((prev) => {
          const base = prev || activeOrder;
          if (!base) return null;
          const updatedSubs = (base.subOrders || [base]).map((so) =>
            okSet.has(so.id) ? { ...so, status: 'confirmed' } : so,
          );
          const nextPrimaryStatus = okSet.has(base.id) ? 'confirmed' : base.status;
          return {
            ...base,
            status: nextPrimaryStatus,
            subOrders: updatedSubs,
          };
        });
        setSelectedBatchIds([]);
      }

      if (failedErrors.length === 0) {
        toast.success(`Đã duyệt thành công ${succeededIds.length} đơn hàng!`);
      } else if (succeededIds.length > 0) {
        toast.warning(
          `Đã duyệt ${succeededIds.length}/${uniqueIds.length} đơn. ${failedErrors.length} đơn thất bại (${failedErrors[0]}).`,
        );
      } else {
        toast.error(failedErrors[0] || 'Duyệt đơn hàng thất bại');
      }
    } finally {
      setBulkApproving(false);
    }
  };

  const activeAdvancedCount = [
    employeeFilter !== 'all',
    sortOrder !== 'desc',
    paymentFilter !== 'all',
    Boolean(fromDate),
    Boolean(toDate),
    minTotal !== '',
    maxTotal !== '',
    hasDiscountOnly,
  ].filter(Boolean).length;

  const isFiltered = Boolean(
    search.trim() || statusFilter !== 'all' || activeAdvancedCount > 0 || page !== 1,
  );

  return (
    <div>
      {/* Page Header */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              Quản lý đơn hàng &amp; Hóa đơn
            </h1>
            {reusedFromCache && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800">
                ⚡ Tái sử dụng DS gốc (Cache)
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {totalItems} hóa đơn trong hệ thống • Bấm chọn hóa đơn bên trái để xem chi tiết và điều phối
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isFiltered && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetAndReuseList}
              className="flex items-center gap-1.5 border-indigo-200 text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
              title="Khôi phục danh sách gốc từ bộ nhớ đệm mà không cần truy vấn lại CSDL"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Đặt lại bộ lọc
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportOrdersExcel}
            disabled={exportingExcel}
            className="flex items-center gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {exportingExcel ? 'Đang xuất...' : 'Xuất Excel'}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchOrders(true)}
            className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
            title="Chủ động đọc lại danh sách mới nhất từ CSDL PostgreSQL"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Tải lại
          </Button>
        </div>
      </div>

      {/* MAIN - SUB SPLIT LAYOUT (Main ~62% > Sub ~38%) */}
      <div className="grid grid-cols-1 lg:grid-cols-[13fr_8fr] gap-5 items-start">
        {/* MAIN PANEL: Compact Toolbar + Wide 5-Column Orders Table */}
        <div className="min-w-0 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          {/* Compact Single-Row Filter Bar */}
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Combined Status + Search Pill */}
              <div className="flex items-center flex-1 min-w-[260px] bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-[#2A5C4A]/25 focus-within:border-[#2A5C4A]">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Lọc trạng thái đơn"
                  className="bg-transparent text-xs font-semibold text-[#1A3A2C] dark:text-[#DEC47E] pr-2 mr-2 border-r border-slate-200 dark:border-slate-700 outline-none cursor-pointer"
                >
                  <option value="all">Tất cả</option>
                  <option value="pending">Chờ xử lý</option>
                  <option value="confirmed">Đã xác nhận</option>
                  <option value="processing">Đang chuẩn bị</option>
                  <option value="shipping">Đang giao</option>
                  <option value="completed">Hoàn tất</option>
                  <option value="cancelled">Đã hủy</option>
                </select>
                <Search className="w-3.5 h-3.5 text-slate-400 mr-1.5 shrink-0" />
                <input
                  type="text"
                  placeholder="Tìm mã đơn, khách hàng, SĐT, sản phẩm..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="bg-transparent border-none outline-none text-xs w-full text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setPage(1);
                    }}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-1 shrink-0"
                    title="Xóa từ khóa tìm kiếm"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Filter Drawer Toggle Button */}
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                  showAdvanced || activeAdvancedCount > 0
                    ? 'bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 text-[#1A3A2C] dark:text-[#DEC47E] border-[#2A5C4A]/30'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Bộ lọc</span>
                {activeAdvancedCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#1A3A2C] text-white font-bold">
                    {activeAdvancedCount}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
                />
              </button>

              <span className="text-xs text-slate-400 dark:text-slate-500 ml-auto whitespace-nowrap">
                Hiển thị <strong className="text-slate-600 dark:text-slate-300">{totalItems}</strong> đơn
              </span>
            </div>

            {/* Collapsible Advanced Filters */}
            {showAdvanced && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Select
                    options={[
                      { value: 'all', label: 'Tất cả nhân viên phụ trách' },
                      ...employeeOptions,
                    ]}
                    value={employeeFilter}
                    onChange={(e) => {
                      setEmployeeFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full"
                  />
                  <Select
                    value={paymentFilter}
                    onChange={(e) => {
                      setPaymentFilter(e.target.value);
                      setPage(1);
                    }}
                    options={[
                      { value: 'all', label: 'Tất cả thanh toán' },
                      { value: 'cod', label: 'COD (Tiền mặt)' },
                      { value: 'momo', label: 'Ví MoMo' },
                    ]}
                    className="w-full"
                  />
                  <Select
                    options={[
                      { value: 'desc', label: 'Sắp xếp: Mới nhất' },
                      { value: 'asc', label: 'Sắp xếp: Cũ nhất' },
                    ]}
                    value={sortOrder}
                    onChange={(e) => {
                      setSortOrder(e.target.value);
                      setPage(1);
                    }}
                    className="w-full"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      setPage(1);
                    }}
                    title="Từ ngày"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => {
                      setToDate(e.target.value);
                      setPage(1);
                    }}
                    title="Đến ngày"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Tiền từ (VNĐ)"
                    value={minTotal}
                    onChange={(e) => {
                      setMinTotal(e.target.value);
                      setPage(1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Đến (VNĐ)"
                    value={maxTotal}
                    onChange={(e) => {
                      setMaxTotal(e.target.value);
                      setPage(1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 whitespace-nowrap cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasDiscountOnly}
                      onChange={(e) => {
                        setHasDiscountOnly(e.target.checked);
                        setPage(1);
                      }}
                    />
                    <span>Có KM / Voucher</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Bulk Approve Bar when 1+ pending orders are selected */}
          {activeSelectedBatchIds.length > 0 && (
            <div className="px-3.5 py-2.5 border-b border-emerald-200 dark:border-emerald-900/60 bg-[#EEF5F1] dark:bg-[#1A3A2C]/40 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#1A3A2C] dark:text-[#DEC47E]">
                <CheckCheck className="w-4 h-4 shrink-0" />
                <span>
                  Đã chọn <strong>{activeSelectedBatchIds.length}</strong> hóa đơn
                  {selectedPendingOrderIds.length !== activeSelectedBatchIds.length
                    ? ` (${selectedPendingOrderIds.length} đơn chờ duyệt)`
                    : ' chờ duyệt'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  icon={bulkApproving ? Loader2 : CheckCheck}
                  disabled={bulkApproving}
                  className={`bg-[#1A3A2C] hover:bg-[#2A5C4A] text-white ${bulkApproving ? '[&_svg]:animate-spin' : ''}`}
                  onClick={() => handleBulkApprove(selectedPendingOrderIds)}
                >
                  {bulkApproving
                    ? 'Đang duyệt...'
                    : `Duyệt ${selectedPendingOrderIds.length} đơn`}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={bulkApproving}
                  onClick={() => setSelectedBatchIds([])}
                >
                  Bỏ chọn
                </Button>
              </div>
            </div>
          )}

          {/* Wide 5-Column Orders Table + Multi-Select Checkbox */}
          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-6 h-6 animate-spin text-[#1A3A2C] dark:text-[#DEC47E]" />
                <span className="ml-2 text-sm text-slate-500">Đang tải danh sách đơn hàng...</span>
              </div>
            ) : groupedOrders.length === 0 ? (
              <div className="text-center py-20 text-slate-500 dark:text-slate-400">
                Không tìm thấy đơn hàng nào phù hợp.
              </div>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                    <th className="pl-3.5 pr-1 py-2.5 w-8">
                      <input
                        type="checkbox"
                        checked={allPendingSelected}
                        disabled={pendingBatchesOnPage.length === 0 || bulkApproving}
                        onChange={toggleSelectAllPendingOnPage}
                        aria-label="Chọn tất cả đơn chờ duyệt trên trang này"
                        title={
                          pendingBatchesOnPage.length > 0
                            ? `Chọn tất cả ${pendingBatchesOnPage.length} hóa đơn chờ duyệt trên trang này`
                            : 'Không có đơn chờ duyệt trên trang này'
                        }
                        className="rounded border-slate-300 text-[#1A3A2C] focus:ring-[#2A5C4A] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Mã đơn</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Ngày đặt</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Tổng tiền</th>
                    <th className="px-3 py-2.5 text-center whitespace-nowrap">Trạng thái</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Thanh toán</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {groupedOrders.map((order) => {
                    const subOrders = order.subOrders || [order];
                    const pendingCountInBatch = subOrders.filter((so) => so.status === 'pending').length;
                    const hasPending = pendingCountInBatch > 0;
                    const isChecked = activeSelectedBatchIds.includes(order.id);
                    const isMerged = subOrders.length > 1;
                    const fin = computeBatchOrderFinancials(subOrders);
                    const userName =
                      order.client?.fullName || order.receiverName || order.user?.fullName || 'Khách hàng';
                    const fullOrderCode = order.orderCode || order.id;
                    const displayOrderCode = `#${formatShortOrderCode(fullOrderCode)}`;
                    const isSelected = activeOrder?.id === order.id;
                    const paymentLabel = getPaymentMethodLabel(order);
                    const paymentStatus = order.payment?.status;

                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrder({ ...order, userName })}
                        className={`transition-colors cursor-pointer border-l-[3px] ${
                          isSelected
                            ? 'bg-[#EEF5F1]/90 dark:bg-[#1A3A2C]/35 border-l-[#1A3A2C] dark:border-l-[#C9A84C]'
                            : isChecked
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-l-emerald-500'
                              : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td
                          className="pl-3.5 pr-1 py-3 align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {hasPending ? (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={bulkApproving}
                              onChange={() => toggleSelectBatch(order.id)}
                              aria-label={`Chọn duyệt ${displayOrderCode}`}
                              title={
                                pendingCountInBatch > 1
                                  ? `Chọn duyệt ${pendingCountInBatch} đơn chờ xác nhận trong hóa đơn này`
                                  : 'Chọn duyệt đơn này'
                              }
                              className="rounded border-slate-300 text-[#1A3A2C] focus:ring-[#2A5C4A] cursor-pointer"
                            />
                          ) : (
                            <span className="block w-4 h-4" />
                          )}
                        </td>
                        <td
                          className="px-3 py-3 text-xs font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E] whitespace-nowrap"
                          title={fullOrderCode}
                        >
                          <div className="flex items-center gap-1.5">
                            <span>{displayOrderCode}</span>
                            {isMerged && (
                              <span className="text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                {subOrders.length} đơn
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatCompactDateTime(order.createdAt)}
                        </td>
                        <td className="px-3 py-3 text-xs text-right whitespace-nowrap">
                          {fin.isPartiallyCancelled ? (
                            <div className="leading-tight">
                              <span className="font-bold text-slate-900 dark:text-slate-100 block">
                                {formatCurrency(fin.activeTotalAmount)}
                              </span>
                              <span className="text-[10px] text-slate-400 line-through">
                                {formatCurrency(fin.originalTotalAmount)}
                              </span>
                            </div>
                          ) : fin.isAllCancelled ? (
                            <div className="leading-tight">
                              <span className="font-bold text-slate-400 block">0 ₫</span>
                              <span className="text-[10px] text-slate-400 line-through">
                                {formatCurrency(fin.originalTotalAmount)}
                              </span>
                            </div>
                          ) : (
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {formatCurrency(fin.activeTotalAmount)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          <Badge variant={getOrderStatusBadgeVariant(order.status)} className="text-[11px]">
                            {getOrderStatusLabel(order.status)}
                          </Badge>
                        </td>
                        <td className="px-3.5 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <div className="truncate max-w-[140px]" title={paymentLabel}>
                            {paymentLabel}
                          </div>
                          {paymentStatus === 'paid' && (
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              Đã thanh toán
                            </span>
                          )}
                          {paymentStatus === 'refunded' && (
                            <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              Đã hoàn tiền
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Server Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Trang <strong className="text-slate-700 dark:text-slate-200">{page}</strong> / {totalPages}
              </p>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  icon={ChevronLeft}
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                />
                <Button
                  variant="outline"
                  size="sm"
                  icon={ChevronRight}
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                />
              </div>
            </div>
          )}
        </div>

        {/* SUB PANEL: Compact Order Receipt & Detail Switcher (~38%) */}
        <div className="min-w-0">
          {activeOrder ? (
            <OrderDetailModal
              inline
              isOpen
              onPrint={() =>
                printInvoicePdf(activeOrder, { onBlocked: (m) => toast.warning(m) })
              }
              order={activeOrder}
              onStatusChange={handleStatusChange}
              onBulkApprove={handleBulkApprove}
              bulkApproving={bulkApproving}
              onOrderUpdated={(updated, meta = {}) => {
                setSelectedOrder((prev) => {
                  const base = prev || activeOrder;
                  if (!base) return updated;
                  const existingSubs = base.subOrders || [base];
                  if (existingSubs.length <= 1) return updated;
                  const updatedHandlingHist = extractOrderEmployees(updated).handlingHistory;
                  const nextSubs = existingSubs.map((so) => {
                    if (so.id === updated.id) return updated;
                    if (meta.syncHandlingAllSiblings && updatedHandlingHist) {
                      return {
                        ...so,
                        statusHistory: [...(so.statusHistory || []), updatedHandlingHist],
                      };
                    }
                    return so;
                  });
                  return {
                    ...base,
                    ...(base.id === updated.id ? updated : {}),
                    subOrders: nextSubs,
                  };
                });
                fetchOrders(true);
              }}
            />
          ) : (
            <div className="bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm min-h-[460px] flex flex-col items-center justify-center p-6 text-center text-slate-400 dark:text-slate-500">
              <Package className="w-10 h-10 mb-2.5 opacity-40" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Chưa có đơn hàng nào
              </p>
              <p className="text-xs mt-1 max-w-[240px]">
                Chọn một hóa đơn ở danh sách bên trái để xem chi tiết sản phẩm và thanh toán.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
