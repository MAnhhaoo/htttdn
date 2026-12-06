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
  Filter,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import { ordersApi, employeesApi, excelApi, downloadBlobResponse } from '../../api';
import { printInvoicePdf } from '@shared/utils/printPdfUtil';
import { formatCurrency, formatDate } from '../../utils/formatHelpers';
import {
  computeBatchOrderFinancials,
  extractOrderEmployees,
  formatShortOrderCode,
  groupOrdersByCheckoutBatch,
} from '../../utils/orderHelpers';
import { usePaginatedCacheList } from '../../hooks/usePaginatedCacheList';
import { Button, Select, useToast } from '../../components/ui';
import OrderDetailModal from './OrderDetailModal';

export default function OrderManagement() {
  const { toast } = useToast();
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
      .catch(() => { });
  }, []);

  const employeeOptions = useMemo(() => {
    return employeeList.map((emp) => ({
      value: emp.id,
      label: `${emp.fullName} (${emp.employeeCode || 'NV'}) - ${emp.department || 'Nhân viên'}`,
    }));
  }, [employeeList]);
  const [selectedOrder, setSelectedOrder] = useState(null);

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
    [statusFilter, employeeFilter, sortOrder, paymentFilter, fromDate, toDate, minTotal, maxTotal, hasDiscountOnly]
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
  const rawGrouped = useMemo(() => groupOrdersByCheckoutBatch(orders), [orders]);

  // Dữ liệu đã được lọc chính xác theo employeeId ở phía server qua extraParams
  const groupedOrders = rawGrouped;

  const handleStatusChange = async (orderId, newStatus, note) => {
    try {
      await ordersApi.updateOrderStatus(orderId, newStatus, note);
      await fetchOrders(true);
      setSelectedOrder((prev) => {
        if (!prev) return prev;
        const updatedSubs = (prev.subOrders || [prev]).map((so) =>
          so.id === orderId ? { ...so, status: newStatus } : so
        );
        return {
          ...prev,
          status: prev.id === orderId ? newStatus : prev.status,
          subOrders: updatedSubs,
        };
      });
      toast.success('Đã cập nhật trạng thái đơn hàng');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cập nhật trạng thái đơn hàng thất bại');
    }
  };

  const isFiltered = Boolean(
    search.trim() ||
    statusFilter !== 'all' ||
    employeeFilter !== 'all' ||
    paymentFilter !== 'all' ||
    fromDate ||
    toDate ||
    minTotal !== '' ||
    maxTotal !== '' ||
    hasDiscountOnly ||
    sortOrder !== 'desc' ||
    page !== 1
  );

  return (
    <div>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Quản lý đơn hàng &amp; Hóa đơn</h1>
            {reusedFromCache && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800">
                ⚡ Tái sử dụng DS gốc (Cache)
              </span>
            )}
          </div>
          <p className="text-slate-500 dark:text-slate-400">
            {totalItems} hóa đơn trong hệ thống • Tự động gộp các đơn cùng lượt đặt và tách chi tiết từng đơn khi bấm xem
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
              Bỏ tìm kiếm (Dùng lại DS gốc)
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
            {exportingExcel ? 'Đang xuất...' : 'Xuất Excel (2 Sheet)'}
          </Button>

          {selectedOrder && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => printInvoicePdf(selectedOrder, { onBlocked: (m) => toast.warning(m) })}
              className="flex items-center gap-1.5 text-indigo-700 border-indigo-200 hover:bg-indigo-50"
            >
              <Printer className="w-3.5 h-3.5" />
              In / Xuất PDF Hóa đơn
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchOrders(true)}
            className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
            title="Chủ động đọc lại danh sách mới nhất từ CSDL PostgreSQL"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Tải lại từ CSDL
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-3">
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg px-3 py-2 flex-1">
              <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                placeholder="Tìm theo mã đơn (#...), tên khách hàng, số điện thoại, hoặc tên sản phẩm..."
                value={search}
                onChange={e => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent border-none outline-none text-sm w-full text-slate-800 dark:text-slate-100"
              />
              {search && (
                <button
                  type="button"
                  onClick={handleResetAndReuseList}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-1"
                  title="Xóa tìm kiếm và dùng lại danh sách đã tải"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Select
                options={[
                  { value: 'all', label: 'Tất cả trạng thái' },
                  { value: 'pending', label: 'Chờ xử lý (Pending)' },
                  { value: 'confirmed', label: 'Đã xác nhận (Confirmed)' },
                  { value: 'processing', label: 'Vendor đang xử lý (Processing)' },
                  { value: 'shipping', label: 'Đang vận chuyển (Shipping)' },
                  { value: 'completed', label: 'Hoàn tất (Completed)' },
                  { value: 'cancelled', label: 'Đã hủy (Cancelled)' }
                ]}
                value={statusFilter}
                onChange={e => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full"
              />

              <Select
                options={[
                  { value: 'all', label: 'Tất cả nhân viên phụ trách' },
                  ...employeeOptions
                ]}
                value={employeeFilter}
                onChange={e => {
                  setEmployeeFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full"
              />

              <Select
                options={[
                  { value: 'desc', label: 'Sắp xếp: Mới nhất (DESC)' },
                  { value: 'asc', label: 'Sắp xếp: Cũ nhất (ASC)' },
                ]}
                value={sortOrder}
                onChange={e => {
                  setSortOrder(e.target.value);
                  setPage(1);
                }}
                className="w-full"
              />
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <Filter className="w-3.5 h-3.5" />
                {showAdvanced ? 'Ẩn tìm kiếm nâng cao' : 'Tìm kiếm nâng cao (Ngày, PTTT, Khoảng tiền, KM)'}
              </button>
            </div>

            {showAdvanced && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <Select
                  value={paymentFilter}
                  onChange={(e) => { setPaymentFilter(e.target.value); setPage(1); }}
                  options={[
                    { value: 'all', label: 'Tất cả PTTT' },
                    { value: 'cod', label: 'COD (Tiền mặt)' },
                    { value: 'momo', label: 'MoMo' },
                  ]}
                />
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
                  title="Từ ngày"
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => { setToDate(e.target.value); setPage(1); }}
                  title="Đến ngày"
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Tiền từ (VNĐ)"
                  value={minTotal}
                  onChange={(e) => { setMinTotal(e.target.value); setPage(1); }}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    placeholder="Đến (VNĐ)"
                    value={maxTotal}
                    onChange={(e) => { setMaxTotal(e.target.value); setPage(1); }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <label className="flex items-center gap-1 whitespace-nowrap cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasDiscountOnly}
                      onChange={(e) => { setHasDiscountOnly(e.target.checked); setPage(1); }}
                    />
                    Có KM
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                <span className="ml-2 text-slate-500">Đang tải...</span>
              </div>
            ) : groupedOrders.length === 0 ? (
              <div className="text-center py-20 text-slate-500 dark:text-slate-400">
                Không tìm thấy đơn hàng nào.
              </div>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                    <th className="px-3 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase whitespace-nowrap">Mã đơn hàng</th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase whitespace-nowrap">Ngày tạo</th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase text-right whitespace-nowrap">Tổng tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {groupedOrders.map(order => {
                    const subOrders = order.subOrders || [order];
                    const isMerged = subOrders.length > 1;
                    const fin = computeBatchOrderFinancials(subOrders);
                    const userName = order.client?.fullName || order.receiverName || order.user?.fullName || 'Khách hàng';
                    const fullOrderCode = order.orderCode || order.id;
                    const displayOrderCode = `#${formatShortOrderCode(fullOrderCode)}`;
                    const isSelected = selectedOrder?.id === order.id;

                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrder({ ...order, userName })}
                        className={`border-b border-slate-100 dark:border-slate-800 transition-colors cursor-pointer ${isSelected
                          ? 'bg-blue-50/80 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                          }`}
                      >
                        <td className="px-3 py-3 text-sm font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap" title={fullOrderCode}>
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
                          {formatDate(order.createdAt)}
                        </td>
                        <td className="px-3 py-3 text-sm text-right whitespace-nowrap">
                          {fin.isPartiallyCancelled ? (
                            <div className="leading-tight">
                              <span className="font-bold text-slate-900 dark:text-slate-100 block">
                                {formatCurrency(fin.activeTotalAmount)}
                              </span>
                              <span className="text-[11px] text-slate-400 line-through">
                                {formatCurrency(fin.originalTotalAmount)}
                              </span>
                              <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold ml-1">
                                • Hủy {fin.cancelledCount}/{fin.totalSubCount}
                              </span>
                            </div>
                          ) : fin.isAllCancelled ? (
                            <div className="leading-tight">
                              <span className="font-bold text-slate-400 dark:text-slate-500 block">
                                0 ₫
                              </span>
                              <span className="text-[11px] text-slate-400 line-through">
                                {formatCurrency(fin.originalTotalAmount)}
                              </span>
                              <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold ml-1">
                                • {isMerged ? `Đã hủy ${fin.totalSubCount}/${fin.totalSubCount}` : 'Đã hủy'}
                              </span>
                            </div>
                          ) : (
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {formatCurrency(fin.activeTotalAmount)}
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
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Trang {page} / {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  icon={ChevronLeft}
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                />
                <Button
                  variant="outline"
                  size="sm"
                  icon={ChevronRight}
                  disabled={page >= totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                />
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          {selectedOrder ? (
            <OrderDetailModal
              inline
              isOpen
              onClose={() => setSelectedOrder(null)}
              order={selectedOrder}
              onStatusChange={handleStatusChange}
              onOrderUpdated={(updated, meta = {}) => {
                setSelectedOrder((prev) => {
                  if (!prev) return updated;
                  const existingSubs = prev.subOrders || [prev];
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
                    ...prev,
                    ...(prev.id === updated.id ? updated : {}),
                    subOrders: nextSubs,
                  };
                });
                fetchOrders(true);
              }}
            />
          ) : (
            <div className="bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm min-h-[520px] flex flex-col items-center justify-center p-6 text-center text-slate-400 dark:text-slate-500">
              <Package className="w-10 h-10 mb-2.5 opacity-40" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Chưa chọn đơn hàng
              </p>
              <p className="text-xs mt-1 max-w-[240px]">
                Bấm vào một hóa đơn ở danh sách bên trái để xem sản phẩm, điều phối nhân sự &amp; vận chuyển.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
