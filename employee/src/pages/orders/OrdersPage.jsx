import { useState, useMemo, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Package, Store, History } from 'lucide-react';
import { useToast } from '@shared/components/ui';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import { useAuth } from '../../contexts/AuthContext';
import { ordersApi } from '../../api/axiosClient';
import { formatOrder } from '../../utils/orderFormat';
import { OrderDetailModal } from '../../components/orders/OrderDetailModal';
import { OrderActionModal } from '../../components/orders/OrderActionModal';
import OrdersListFilterBar from './components/OrdersListFilterBar';
import OrdersTableSection from './components/OrdersTableSection';
import OrdersSlaView from './components/OrdersSlaView';
import OrdersAuditView from './components/OrdersAuditView';

const SUB_VIEWS = [
  { key: 'list', label: 'Danh sách điều phối', icon: Package },
  { key: 'sla', label: 'Theo dõi SLA Vendor', icon: Store },
  { key: 'audit', label: 'Nhật ký thao tác trang hiện tại', icon: History },
];

export const OrdersPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeView = searchParams.get('view') || 'list';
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

  // SLA & Audit sub-view local filters
  const [slaSearch, setSlaSearch] = useState('');
  const debouncedSlaSearch = useDebouncedValue(slaSearch, 300);
  const [urgingOrderId, setUrgingOrderId] = useState(null);
  const [urgedSuccessMap, setUrgedSuccessMap] = useState({});

  const [auditActorFilter, setAuditActorFilter] = useState('all');
  const [auditSearch, setAuditSearch] = useState('');
  const debouncedAuditSearch = useDebouncedValue(auditSearch, 300);

  // Server-side orders & counts state
  const [orders, setOrders] = useState([]);
  const [countsByStatus, setCountsByStatus] = useState(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  // Modals state owned cleanly by OrdersPage
  const [detailOrderId, setDetailOrderId] = useState(null);
  const [detailFallbackOrder, setDetailFallbackOrder] = useState(null);
  const [actionModal, setActionModal] = useState(null);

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

  const detailOrder = useMemo(() => {
    if (!detailOrderId) return null;
    return orders.find((o) => o.id === detailOrderId) || detailFallbackOrder;
  }, [detailOrderId, orders, detailFallbackOrder]);

  const openDetailModal = (order) => {
    setDetailFallbackOrder(order);
    setDetailOrderId(order.id);
  };

  const closeDetailModal = () => {
    setDetailOrderId(null);
    setDetailFallbackOrder(null);
  };

  const openActionModal = (order, mode) => {
    setActionModal({ order, mode });
  };

  const canDispatch = user?.department?.includes('Điều phối') || user?.role === 'admin';
  const canHandleException = user?.department?.includes('Sự cố') || user?.role === 'admin';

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

  // Audit history sub-view list (current page)
  const auditHistories = useMemo(() => {
    const list = [];
    orders.forEach((order) => {
      (order.statusHistory || []).forEach((h) => {
        list.push({
          ...h,
          orderId: order.id,
          orderCode: order.orderCode,
          orderTotal: order.totalAmount,
          receiverName: order.receiverName,
        });
      });
    });
    const sorted = list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return sorted.filter((h) => {
      if (auditActorFilter !== 'all') {
        if (auditActorFilter === 'employee' && !h.actorRole?.includes('Nhân viên')) return false;
        if (auditActorFilter === 'admin' && !h.actorRole?.includes('Admin')) return false;
        if (auditActorFilter === 'vendor' && !h.actorRole?.includes('Vendor')) return false;
        if (auditActorFilter === 'client' && !h.actorRole?.includes('Khách hàng')) return false;
      }
      if (debouncedAuditSearch.trim()) {
        const q = debouncedAuditSearch.toLowerCase();
        return (
          (h.orderCode || '').toLowerCase().includes(q) ||
          (h.actorName || '').toLowerCase().includes(q) ||
          (h.note || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, auditActorFilter, debouncedAuditSearch]);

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

  const pendingCount =
    countsByStatus?.pending ?? orders.filter((o) => o.status === 'pending').length;
  const confirmedCount =
    countsByStatus?.confirmed ?? orders.filter((o) => o.status === 'confirmed').length;
  const exceptionCount = orders.filter((o) => o.exception !== null).length;
  const slaWarningCount = orders.filter((o) => o.isVendorSlaWarning).length;
  const totalValue = filteredOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);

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
            Xác nhận đơn, bàn giao đối tác Vendor, theo dõi cam kết SLA &gt;6h và tra cứu nhật ký
            thao tác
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
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300">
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

          <OrdersTableSection
            orders={filteredOrders}
            loading={loading}
            canDispatch={canDispatch}
            canHandleException={canHandleException}
            onOpenDetail={openDetailModal}
            onOpenAction={openActionModal}
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            onPageChange={(nextPage) => updateUrlParams({ page: String(nextPage) })}
          />
        </>
      )}

      {/* SUB-VIEW 2: THEO DÕI SLA VENDOR */}
      {activeView === 'sla' && (
        <OrdersSlaView
          slaVendorOrders={slaVendorOrders}
          slaSearch={slaSearch}
          onSlaSearchChange={setSlaSearch}
          urgingOrderId={urgingOrderId}
          urgedSuccessMap={urgedSuccessMap}
          canHandleException={canHandleException}
          onOpenDetail={openDetailModal}
          onUrgeVendor={handleUrgeVendor}
          onOpenException={(order) => openActionModal(order, 'exception')}
        />
      )}

      {/* SUB-VIEW 3: NHẬT KÝ THAO TÁC TRANG HIỆN TẠI */}
      {activeView === 'audit' && (
        <OrdersAuditView
          auditHistories={auditHistories}
          auditSearch={auditSearch}
          onAuditSearchChange={setAuditSearch}
          auditActorFilter={auditActorFilter}
          onActorFilterChange={setAuditActorFilter}
          onSelectOrderById={(orderId) => {
            const found = orders.find((o) => o.id === orderId);
            if (found) openDetailModal(found);
          }}
        />
      )}

      {/* Order Detail Modal */}
      <OrderDetailModal
        order={detailOrder}
        user={user}
        isOpen={Boolean(detailOrder)}
        onClose={closeDetailModal}
        onOpenConfirm={(o) => openActionModal(o, 'confirm')}
        onOpenReject={(o) => openActionModal(o, 'reject')}
        onOpenTransfer={(o) => openActionModal(o, 'transfer')}
        onOpenException={(o) => openActionModal(o, 'exception')}
        onRefundHandled={fetchOrders}
      />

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
