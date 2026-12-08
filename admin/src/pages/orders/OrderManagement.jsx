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
  getOrderStatusBadgeVariant,
  getOrderStatusLabel,
  groupOrdersByCheckoutBatch,
} from '../../utils/orderHelpers';
import { usePaginatedCacheList } from '../../hooks/usePaginatedCacheList';
import { Badge, Button, Select, useToast } from '../../components/ui';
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
              title="Đặt lại tất cả bộ lọc về mặc định"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Xóa bộ lọc
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportOrdersExcel}
            disabled={exportingExcel}
            className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {exportingExcel ? 'Đang xuất...' : 'Xuất Excel'}
          </Button>

          {selectedOrder && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => printInvoicePdf(selectedOrder, { onBlocked: (m) => toast.warning(m) })}
              className="flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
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
            title="Tải lại danh sách đơn hàng mới nhất"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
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
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-1 cursor-pointer"
                  title="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Select
                options={[
                  { value: 'all', label: 'Tất cả trạng thái' },
                  { value: 'pending', label: 'Chờ xác nhận' },
                  { value: 'confirmed', label: 'Đã xác nhận' },
                  { value: 'processing', label: 'Đang đóng gói' },
                  { value: 'shipping', label: 'Đang giao hàng' },
                  { value: 'completed', label: 'Hoàn thành' },
                  { value: 'cancelled', label: 'Đã hủy' }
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
                  { value: 'desc', label: 'Sắp xếp: Mới nhất' },
                  { value: 'asc', label: 'Sắp xếp: Cũ nhất' },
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
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5" />
                {showAdvanced ? 'Ẩn tìm kiếm nâng cao' : 'Tìm kiếm nâng cao (Ngày, PTTT, Khoảng tiền, KM)'}
              </button>
            </div>

            {showAdvanced && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <Select
                  value={paymentFilter}
                  onChange={(e) => { setPaymentFilter(e.target.value); setPage(1); }}
                  options={[
                    { value: 'all', label: 'Tất cả PTTT' },
                    { value: 'cod', label: 'Thanh toán khi nhận hàng (COD)' },
                    { value: 'momo', label: 'Ví MoMo' },
                  ]}
                />
                <label className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasDiscountOnly}
                    onChange={(e) => { setHasDiscountOnly(e.target.checked); setPage(1); }}
                  />
                  <span>Chỉ đơn có khuyến mãi</span>
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
                  title="Từ ngày"
                  aria-label="Từ ngày"
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => { setToDate(e.target.value); setPage(1); }}
                  title="Đến ngày"
                  aria-label="Đến ngày"
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Tiền từ (VNĐ)"
                  value={minTotal}
                  onChange={(e) => { setMinTotal(e.target.value); setPage(1); }}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Đến (VNĐ)"
                  value={maxTotal}
                  onChange={(e) => { setMaxTotal(e.target.value); setPage(1); }}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          <div className="w-full">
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
              <table className="w-full table-fixed text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                    <th className="px-3 py-2.5 w-[33%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">Mã đơn hàng</th>
                    <th className="px-2.5 py-2.5 w-[33%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">Khách hàng</th>
                    <th className="px-3 py-2.5 w-[34%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase text-right">Tổng tiền &amp; TT</th>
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
                    const uniqueStatuses = [...new Set(subOrders.map((so) => so.status))];
                    const effectiveStatus = uniqueStatuses.length === 1 ? uniqueStatuses[0] : 'mixed';

                    return (
                      <tr
                        key={order.id}
                        tabIndex={0}
                        onClick={() => setSelectedOrder({ ...order, userName })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedOrder({ ...order, userName });
                          }
                        }}
                        className={`border-b border-slate-100 dark:border-slate-800 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${isSelected
                          ? 'bg-blue-50/80 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                          }`}
                      >
                        <td className="px-3 py-3 align-top" title={fullOrderCode}>
                          <div className="flex items-center gap-1.5 flex-wrap text-xs sm:text-sm font-mono font-bold text-blue-600 dark:text-blue-400">
                            <span className="truncate">{displayOrderCode}</span>
                            {isMerged && (
                              <span className="text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0">
                                {subOrders.length} đơn
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {formatDate(order.createdAt)}
                          </div>
                        </td>
                        <td className="px-2.5 py-3 text-xs text-slate-700 dark:text-slate-200 align-top">
                          <div className="font-semibold truncate" title={userName}>{userName}</div>
                          {(order.receiverPhone || order.client?.phone) && (
                            <div className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                              {order.receiverPhone || order.client?.phone}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right align-top">
                          {fin.isPartiallyCancelled ? (
                            <div className="leading-tight">
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block whitespace-nowrap">
                                {formatCurrency(fin.activeTotalAmount)}
                              </span>
                              <span className="text-[10px] text-slate-400 line-through block whitespace-nowrap">
                                {formatCurrency(fin.originalTotalAmount)}
                              </span>
                            </div>
                          ) : fin.isAllCancelled ? (
                            <div className="leading-tight">
                              <span className="text-xs font-bold text-slate-400 dark:text-slate-500 block whitespace-nowrap">
                                0 ₫
                              </span>
                              <span className="text-[10px] text-slate-400 line-through block whitespace-nowrap">
                                {formatCurrency(fin.originalTotalAmount)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block whitespace-nowrap">
                              {formatCurrency(fin.activeTotalAmount)}
                            </span>
                          )}
                          <div className="mt-1 flex justify-end">
                            <Badge variant={getOrderStatusBadgeVariant(effectiveStatus)} className="text-[10px]">
                              {getOrderStatusLabel(effectiveStatus)}
                            </Badge>
                          </div>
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
