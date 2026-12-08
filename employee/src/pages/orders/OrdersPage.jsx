import { useState, useMemo, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Package, Store } from 'lucide-react';
import { useToast, useConfirm } from '@shared/components/ui';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import { useAuth } from '../../contexts/AuthContext';
import { ordersApi } from '../../api/axiosClient';
import { isExceptionDepartment } from '../../utils/departmentHelpers';
import { formatOrder, groupOrdersByCheckoutBatch } from '../../utils/orderFormat';
import { OrderDetailModal } from '../../components/orders/OrderDetailModal';
import { OrderActionModal } from '../../components/orders/OrderActionModal';
import OrdersListFilterBar from './components/OrdersListFilterBar';
import OrdersTableSection from './components/OrdersTableSection';
import OrdersSlaView from './components/OrdersSlaView';

const SUB_VIEWS = [
  { key: 'list', label: 'Danh sách điều phối', icon: Package },
  { key: 'sla', label: 'Theo dõi SLA Vendor', icon: Store },
];

export const OrdersPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawView = searchParams.get('view') || 'list';
  const activeView = rawView === 'sla' ? 'sla' : 'list';
  const currentTab = searchParams.get('status') || 'all';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [pageSize] = useState(20);
  const [onlyExceptions, setOnlyExceptions] = useState(
    () => searchParams.get('exception') === 'true',
  );
  const [onlyMyScope, setOnlyMyScope] = useState(false);
  const [onlyMyAssigned, setOnlyMyAssigned] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 300);

  // SLA sub-view local filters
  const [slaSearch, setSlaSearch] = useState('');
  const debouncedSlaSearch = useDebouncedValue(slaSearch, 300);
  const [urgingOrderId, setUrgingOrderId] = useState(null);
  const [urgedSuccessMap, setUrgedSuccessMap] = useState({});

  // Server-side orders & counts state
  const [orders, setOrders] = useState([]);
  const [countsByStatus, setCountsByStatus] = useState(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  // Main-Sub selected order for list view + Action modal state
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [actionModal, setActionModal] = useState(null);
  const [batchSubmitting, setBatchSubmitting] = useState(false);

  const updateUrlParams = useCallback(
    (patch) => {
      const next = new URLSearchParams(searchParams);
      Object.entries(patch).forEach(([k, v]) => {
        if (
          v === null ||
          v === undefined ||
          v === '' ||
          (k === 'view' && v === 'list') ||
          (k === 'status' && v === 'all')
        ) {
          next.delete(k);
        } else {
          next.set(k, String(v));
        }
      });
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        itemPerPage: pageSize,
        sortOrder: 'desc',
        ...(activeView === 'list' && currentTab !== 'all' ? { status: currentTab } : {}),
        ...(activeView === 'list' && debouncedSearch.trim()
          ? { search: debouncedSearch.trim() }
          : {}),
      };

      const res = await ordersApi.listAll(params);
      const rawList = res?.list || res?.data?.list || (Array.isArray(res) ? res : []);
      if (Array.isArray(rawList)) {
        setOrders(rawList.map(formatOrder).filter(Boolean));
      }
      if (res?.countsByStatus) {
        setCountsByStatus(res.countsByStatus);
      }
      if (res?.totalItems !== undefined) {
        setTotalItems(res.totalItems);
      }
      if (res?.totalPages !== undefined) {
        setTotalPages(Math.max(1, res.totalPages));
      }
    } catch (err) {
      toast.error(`Không thể tải danh sách đơn hàng: ${err.response?.data?.message || err.message}`);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, activeView, currentTab, debouncedSearch, toast]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    window.addEventListener('miva:orders', fetchOrders);
    return () => window.removeEventListener('miva:orders', fetchOrders);
  }, [fetchOrders]);

  const openActionModal = (order, mode) => {
    setActionModal({ order, mode });
  };

  const canHandleException = isExceptionDepartment(user?.department) || user?.role === 'admin';

  // Client-side scope & assigned filters
  const filteredOrders = useMemo(() => {
    return orders
      .filter((order) => {
        if (onlyMyScope && user) {
          if (user.assignedOrderScope === 'region_north' && order.region !== 'region_north') {
            return false;
          }
          if (user.assignedOrderScope === 'region_central' && order.region !== 'region_central') {
            return false;
          }
          if (user.assignedOrderScope === 'region_south' && order.region !== 'region_south') {
            return false;
          }
          if (
            user.assignedOrderScope === 'high_value_orders' &&
            (order.totalAmount || 0) < 1500000
          ) {
            return false;
          }
        }

        if (onlyMyAssigned && user) {
          const isMine =
            order.assignedCarrier?.id === user.id ||
            order.assignedCarrier?.employeeCode === user.employeeCode ||
            order.assignedCarrier?.email === user.email ||
            order.shipments?.some(
              (s) => s.carrierId === user.id || s.carrier?.email === user.email,
            ) ||
            order.handlingEmployee?.id === user.id ||
            order.handlingEmployee?.employeeCode === user.employeeCode ||
            order.exceptionEmployee?.id === user.id ||
            order.exceptionEmployee?.employeeCode === user.employeeCode ||
            order.statusHistory?.some(
              (h) =>
                h.employeeId === user.id ||
                h.employee?.id === user.id ||
                (user.employeeCode && h.employee?.employeeCode === user.employeeCode),
            );
          if (!isMine) return false;
        }

        if (onlyExceptions && !order.exception) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [orders, onlyExceptions, onlyMyScope, onlyMyAssigned, user]);

  // SLA Vendor sub-view list
  const slaVendorOrders = useMemo(() => {
    const base = orders.filter(
      (o) => o.assignedVendor !== null || o.status === 'processing' || o.status === 'shipping',
    );
    if (!debouncedSlaSearch.trim()) return base;
    const q = debouncedSlaSearch.toLowerCase();
    return base.filter(
      (o) =>
        (o.orderCode || '').toLowerCase().includes(q) ||
        (o.orderVendors || []).some(
          (v) => v.name?.toLowerCase().includes(q) || v.code?.toLowerCase().includes(q),
        ) ||
        o.assignedVendor?.name?.toLowerCase().includes(q) ||
        o.receiverName?.toLowerCase().includes(q),
    );
  }, [orders, debouncedSlaSearch]);

  const handleUrgeVendor = async (order) => {
    try {
      setUrgingOrderId(order.id);
      const vendorName = order.assignedVendor?.name || 'Đối tác';
      await ordersApi.updateStatus(order.id, {
        status: order.status,
        note: `[Đốc thúc xuất kho] Nhân viên yêu cầu kho ${vendorName} ưu tiên xuất kiện hàng ngay!`,
        notifyTarget: 'vendor',
        title: `[Khẩn cấp] Đốc thúc xuất kho đơn #${order.orderCode || order.id.slice(0, 8)}`,
      });
      toast.success(`Đã gửi thông báo đốc thúc xuất kho tới ${vendorName}!`);
      setUrgedSuccessMap((prev) => ({ ...prev, [order.id]: true }));
      setTimeout(() => {
        setUrgedSuccessMap((prev) => ({ ...prev, [order.id]: false }));
      }, 4000);
      await fetchOrders();
    } catch (err) {
      toast.error(`Lỗi gửi đốc thúc Vendor: ${err.response?.data?.message || err.message}`);
    } finally {
      setUrgingOrderId(null);
    }
  };

  const handleBatchConfirm = async (pendingSubOrders) => {
    if (!pendingSubOrders?.length) return;
    const confirmed = await confirm({
      title: 'Xác nhận duyệt hàng loạt',
      message: `Bạn có chắc chắn muốn duyệt đồng thời ${pendingSubOrders.length} đơn hàng đang chờ xác nhận trong hóa đơn gộp này?`,
      confirmText: `Duyệt ${pendingSubOrders.length} đơn`,
      cancelText: 'Hủy bỏ',
      variant: 'warning',
    });
    if (!confirmed) return;

    setBatchSubmitting(true);
    try {
      const results = await Promise.allSettled(
        pendingSubOrders.map((so) =>
          ordersApi.updateStatus(so.id, {
            status: 'confirmed',
            note: '[Điều phối] Duyệt hàng loạt toàn bộ đơn con trong hóa đơn gộp',
          }),
        ),
      );
      const fulfilledCount = results.filter((r) => r.status === 'fulfilled').length;
      const rejected = results.filter((r) => r.status === 'rejected');

      if (rejected.length === 0) {
        toast.success(`Đã duyệt thành công ${fulfilledCount} đơn hàng trong hóa đơn gộp!`);
      } else if (fulfilledCount > 0) {
        const firstErr = rejected[0].reason;
        toast.warning(
          `Đã duyệt ${fulfilledCount}/${pendingSubOrders.length} đơn. ${rejected.length} đơn gặp lỗi: ${firstErr?.response?.data?.message || firstErr?.message || 'Không thể xử lý'}`,
        );
      } else {
        const firstErr = rejected[0].reason;
        toast.error(
          `Lỗi duyệt hàng loạt: ${firstErr?.response?.data?.message || firstErr?.message || 'Không thể xử lý'}`,
        );
      }
    } finally {
      await fetchOrders();
      setBatchSubmitting(false);
    }
  };

  const handleBatchTransfer = async (confirmedSubOrders) => {
    if (!confirmedSubOrders?.length) return;
    const confirmed = await confirm({
      title: 'Xác nhận bàn giao hàng loạt',
      message: `Bạn có chắc chắn muốn bàn giao đồng thời ${confirmedSubOrders.length} đơn hàng cho nhà bán hàng xử lý?`,
      confirmText: `Bàn giao ${confirmedSubOrders.length} đơn`,
      cancelText: 'Hủy bỏ',
      variant: 'warning',
    });
    if (!confirmed) return;

    setBatchSubmitting(true);
    try {
      const results = await Promise.allSettled(
        confirmedSubOrders.map((so) =>
          ordersApi.updateStatus(so.id, {
            status: 'processing',
            note: '[Điều phối] Bàn giao hàng loạt toàn bộ đơn con cho kho Vendor xử lý',
            notifyTarget: 'vendor',
          }),
        ),
      );
      const fulfilledCount = results.filter((r) => r.status === 'fulfilled').length;
      const rejected = results.filter((r) => r.status === 'rejected');

      if (rejected.length === 0) {
        toast.success(`Đã bàn giao ${fulfilledCount} đơn hàng trong hóa đơn gộp cho Vendor!`);
      } else if (fulfilledCount > 0) {
        const firstErr = rejected[0].reason;
        toast.warning(
          `Đã bàn giao ${fulfilledCount}/${confirmedSubOrders.length} đơn. ${rejected.length} đơn gặp lỗi: ${firstErr?.response?.data?.message || firstErr?.message || 'Không thể xử lý'}`,
        );
      } else {
        const firstErr = rejected[0].reason;
        toast.error(
          `Lỗi chuyển Vendor hàng loạt: ${firstErr?.response?.data?.message || firstErr?.message || 'Không thể xử lý'}`,
        );
      }
    } finally {
      await fetchOrders();
      setBatchSubmitting(false);
    }
  };

  const mergedFilteredOrders = useMemo(
    () => groupOrdersByCheckoutBatch(filteredOrders),
    [filteredOrders],
  );
  const mergedSlaOrders = useMemo(
    () => groupOrdersByCheckoutBatch(slaVendorOrders),
    [slaVendorOrders],
  );

  const pendingCount =
    countsByStatus?.pending ?? orders.filter((o) => o.status === 'pending').length;
  const confirmedCount =
    countsByStatus?.confirmed ?? orders.filter((o) => o.status === 'confirmed').length;
  const exceptionCount = orders.filter((o) => o.exception !== null).length;
  const slaWarningCount = orders.filter((o) => o.isVendorSlaWarning).length;
  const totalValue = filteredOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);

  const selectedListOrder =
    mergedFilteredOrders.find((o) => o.id === selectedOrderId) || mergedFilteredOrders[0] || null;

  return (
    <div className="space-y-6">
      {/* Workspace Header + Sub-view Switcher */}
      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="w-5 h-5 text-[#1A3A2C] dark:text-[#DEC47E]" />
            <span>Điều Phối &amp; Giám Sát Đơn Hàng</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Xác nhận đơn, bàn giao đối tác Vendor và theo dõi cam kết SLA &gt;6h
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-xl">
          {SUB_VIEWS.map((sv) => {
            const Icon = sv.icon;
            const isActive = activeView === sv.key;
            return (
              <button
                key={sv.key}
                type="button"
                onClick={() => updateUrlParams({ view: sv.key, page: '1' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-white dark:bg-[#1A3A2C] text-[#1A3A2C] dark:text-[#DEC47E] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{sv.label}</span>
                {sv.key === 'sla' && slaWarningCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300">
                    {slaWarningCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-VIEW 1: DANH SÁCH ĐIỀU PHỐI */}
      {activeView === 'list' && (
        <>
          <OrdersListFilterBar
            pendingCount={pendingCount}
            confirmedCount={confirmedCount}
            exceptionCount={exceptionCount}
            slaWarningCount={slaWarningCount}
            totalValue={totalValue}
            filteredCount={filteredOrders.length}
            searchQuery={searchQuery}
            onSearchChange={(val) => {
              setSearchQuery(val);
              if (page !== 1) updateUrlParams({ page: '1' });
            }}
            onlyMyScope={onlyMyScope}
            onToggleMyScope={setOnlyMyScope}
            onlyMyAssigned={onlyMyAssigned}
            onToggleMyAssigned={setOnlyMyAssigned}
            onlyExceptions={onlyExceptions}
            onToggleExceptions={() => setOnlyExceptions(!onlyExceptions)}
            loading={loading}
            onRefresh={fetchOrders}
            currentTab={currentTab}
            countsByStatus={countsByStatus}
            totalItems={totalItems}
            onSelectTab={(tabKey) => updateUrlParams({ status: tabKey, page: '1' })}
          />

          {/* MAIN - SUB SPLIT LAYOUT (45% / 55%) */}
          <div className="grid grid-cols-1 lg:grid-cols-[9fr_11fr] gap-5 items-start">
            <div className="min-w-0">
              <OrdersTableSection
                orders={mergedFilteredOrders}
                loading={loading}
                selectedOrderId={selectedListOrder?.id || null}
                onSelectOrder={(order) => setSelectedOrderId(order.id)}
                page={page}
                totalPages={totalPages}
                totalItems={totalItems}
                onPageChange={(nextPage) => updateUrlParams({ page: String(nextPage) })}
              />
            </div>

            <div className="min-w-0">
              <OrderDetailModal
                inline
                order={selectedListOrder}
                user={user}
                onOpenConfirm={(o) => openActionModal(o, 'confirm')}
                onOpenReject={(o) => openActionModal(o, 'reject')}
                onOpenTransfer={(o) => openActionModal(o, 'transfer')}
                onOpenException={(o) => openActionModal(o, 'exception')}
                onBatchConfirm={handleBatchConfirm}
                onBatchTransfer={handleBatchTransfer}
                batchSubmitting={batchSubmitting}
                onRefundHandled={fetchOrders}
              />
            </div>
          </div>
        </>
      )}

      {/* SUB-VIEW 2: THEO DÕI SLA VENDOR */}
      {activeView === 'sla' && (
        <OrdersSlaView
          slaVendorOrders={mergedSlaOrders}
          slaSearch={slaSearch}
          onSlaSearchChange={setSlaSearch}
          urgingOrderId={urgingOrderId}
          urgedSuccessMap={urgedSuccessMap}
          canHandleException={canHandleException}
          onUrgeVendor={handleUrgeVendor}
          onOpenConfirm={(o) => openActionModal(o, 'confirm')}
          onOpenReject={(o) => openActionModal(o, 'reject')}
          onOpenTransfer={(o) => openActionModal(o, 'transfer')}
          onOpenException={(o) => openActionModal(o, 'exception')}
          onBatchConfirm={handleBatchConfirm}
          onBatchTransfer={handleBatchTransfer}
          batchSubmitting={batchSubmitting}
          onRefundHandled={fetchOrders}
          user={user}
        />
      )}

      {/* Unified Order Action Modal */}
      <OrderActionModal
        order={actionModal?.order || null}
        mode={actionModal?.mode || 'confirm'}
        isOpen={Boolean(actionModal?.order)}
        onClose={() => setActionModal(null)}
        onSuccess={fetchOrders}
      />
    </div>
  );
};
