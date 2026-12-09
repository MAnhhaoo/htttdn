import { useState, useEffect, useCallback, useMemo } from 'react';
import { Truck, Search, RefreshCw, CheckCircle2, Clock } from 'lucide-react';
import { useToast } from '@shared/components/ui';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import { shippingApi, ordersApi } from '../../api/axiosClient';
import { useAuth } from '../../contexts/AuthContext';
import { formatShortOrderCode } from '../../utils/orderFormat';
import ShipmentSubPanel from './components/ShipmentSubPanel';
import ShipmentUpdateModal from './components/ShipmentUpdateModal';
import ShipmentDetailModal from './components/ShipmentDetailModal';
import ShipmentEscalateModal from './components/ShipmentEscalateModal';
import { formatShipmentDateTime, getShipmentStatusConfig } from './components/shipmentStatus';

const SHIPMENT_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ tiếp nhận' },
  { key: 'picking_up', label: 'Lấy hàng Vendor' },
  { key: 'in_transit', label: 'Luân chuyển Hub' },
  { key: 'out_for_delivery', label: 'Đang giao hàng' },
  { key: 'delivered', label: 'Thành công' },
  { key: 'failed', label: 'Sự cố' },
];

export const InternalShippingPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [shipments, setShipments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);

  // Modals state
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isUpdateOpen, setIsUpdateOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState('in_transit');
  const [locationText, setLocationText] = useState('');
  const [descriptionText, setDescriptionText] = useState('');
  const [failedReason, setFailedReason] = useState('');
  const [updating, setUpdating] = useState(false);

  // Escalation to Admin Modal
  const [escalateShipment, setEscalateShipment] = useState(null);
  const [escalateReason, setEscalateReason] = useState('Khách từ chối nhận / Bom hàng');
  const [escalatePriority, setEscalatePriority] = useState('high');
  const [escalateNote, setEscalateNote] = useState('');
  const [escalating, setEscalating] = useState(false);

  // Main–Sub: vận đơn đang chọn ở bảng bên trái và hành trình hiển thị ở panel bên phải
  const [activeId, setActiveId] = useState(null);
  const [eventsState, setEventsState] = useState({ key: '', list: [] });

  const fetchShipments = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        page: 1,
        itemPerPage: 50,
        ...(debouncedSearch.trim() ? { q: debouncedSearch.trim() } : {}),
        ...(activeTab !== 'all' ? { status: activeTab } : {}),
      };

      const res = await shippingApi.getShipments(params);
      const rawList = res.list || res.data?.list || (Array.isArray(res) ? res : []);
      // Lớp bảo vệ kép: bưu tá chỉ thấy đúng kiện hàng được phân công cho chính mình
      const list = user
        ? rawList.filter((item) => item.carrierId === user.id || item.carrier?.id === user.id)
        : rawList;
      setShipments(list);
      if (res?.summary) {
        setSummary(res.summary);
      }
    } catch {
      toast.error('Không thể tải danh sách vận đơn nội bộ.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, activeTab, user, toast]);

  useEffect(() => {
    fetchShipments();
  }, [fetchShipments]);

  useEffect(() => {
    window.addEventListener('miva:shipping', fetchShipments);
    return () => window.removeEventListener('miva:shipping', fetchShipments);
  }, [fetchShipments]);

  const handleOpenUpdate = (shipment, suggestedStatus) => {
    setSelectedShipment(shipment);
    const targetStatus = suggestedStatus || 'in_transit';
    setNextStatus(targetStatus);

    let defaultLoc = 'Hub Logistics Nội bộ MIVA';
    let defaultDesc = '';

    if (targetStatus === 'picking_up') {
      defaultLoc = shipment.order?.vendor?.storeName || 'Kho Vendor';
      defaultDesc = 'Bưu tá đã tiếp nhận đơn và đang tới lấy hàng tại kho Vendor';
    } else if (targetStatus === 'in_transit') {
      defaultLoc = 'Hub Logistics Phân loại MIVA';
      defaultDesc = 'Đã lấy hàng thành công từ Vendor, đang luân chuyển qua Hub phân loại';
    } else if (targetStatus === 'out_for_delivery') {
      defaultLoc = shipment.shippingAddress
        ? `Tuyến: ${shipment.shippingAddress.split(',').slice(-2).join(',').trim()}`
        : 'Tuyến giao hàng';
      defaultDesc = 'Đã xuất kho Hub, bưu tá đang trên đường đi giao đến người nhận';
    } else if (targetStatus === 'delivered') {
      defaultLoc = shipment.shippingAddress || 'Địa chỉ khách hàng';
      defaultDesc = 'Đã giao kiện hàng thành công cho người nhận';
    } else if (targetStatus === 'failed') {
      defaultLoc = shipment.shippingAddress || 'Địa chỉ khách hàng';
      defaultDesc = 'Giao hàng không thành công';
    }

    setLocationText(defaultLoc);
    setDescriptionText(defaultDesc);
    setFailedReason('');
    setIsUpdateOpen(true);
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    try {
      setUpdating(true);
      await shippingApi.updateStatus(selectedShipment.id, {
        status: nextStatus,
        location: locationText,
        description: descriptionText,
        failedReason: nextStatus === 'failed' ? failedReason : undefined,
      });
      setIsUpdateOpen(false);
      toast.success('Đã cập nhật trạng thái vận đơn thành công!');
      fetchShipments();
    } catch (err) {
      toast.error(
        `Lỗi cập nhật trạng thái vận chuyển: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setUpdating(false);
    }
  };

  const handleOpenEscalate = (shipment) => {
    setEscalateShipment(shipment);
    setEscalateReason(shipment.failedReason || 'Khách từ chối nhận / Bom hàng');
    setEscalatePriority('high');
    setEscalateNote(shipment.failedReason ? `Bưu tá báo sự cố: ${shipment.failedReason}` : '');
  };

  const handleEscalateSubmit = async (e) => {
    e.preventDefault();
    if (!escalateShipment?.orderId) {
      toast.error('Không tìm thấy thông tin đơn hàng gốc của kiện hàng này');
      return;
    }
    try {
      setEscalating(true);
      const note = `[Chuyển tiếp Admin xử lý] Kiện ${escalateShipment.trackingNumber || escalateShipment.id}. Mức độ: ${escalatePriority}. Lý do: ${escalateReason}. Chi tiết: ${escalateNote}`;
      await ordersApi.updateStatus(escalateShipment.orderId, {
        status: escalateShipment.order?.status || 'shipping',
        note,
        notifyTarget: 'admin',
        title: `[Báo cáo sự cố bưu tá] Vận đơn #${escalateShipment.trackingNumber || escalateShipment.id}`,
      });
      toast.success('Đã lập báo cáo sự cố & gửi thông báo thành công đến Admin!');
      setEscalateShipment(null);
      fetchShipments();
    } catch (err) {
      toast.error(`Lỗi chuyển tiếp sự cố: ${err.response?.data?.message || err.message}`);
    } finally {
      setEscalating(false);
    }
  };

  const handleOpenDetail = async (shipment) => {
    try {
      const full = await shippingApi.getShipment(shipment.id);
      setSelectedShipment(full);
      setIsDetailOpen(true);
    } catch {
      toast.error('Không thể tải chi tiết vận đơn');
    }
  };

  const pendingCount = summary?.pending ?? shipments.filter((s) => s.status === 'pending').length;
  const inTransitCount =
    summary?.inTransit ??
    shipments.filter(
      (s) =>
        s.status === 'assigned' ||
        s.status === 'picking_up' ||
        s.status === 'in_transit' ||
        s.status === 'out_for_delivery',
    ).length;
  const deliveredCount =
    summary?.delivered ?? shipments.filter((s) => s.status === 'delivered').length;

  // Vận đơn đang hiển thị ở panel Sub: ưu tiên dòng người dùng đã chọn, mặc định lấy dòng đầu tiên
  const activeShipment = useMemo(
    () => shipments.find((s) => s.id === activeId) || shipments[0] || null,
    [shipments, activeId],
  );
  const eventsKey = activeShipment
    ? `${activeShipment.id}|${activeShipment.status}|${activeShipment.updatedAt || ''}`
    : '';
  const loadingEvents = Boolean(eventsKey) && eventsState.key !== eventsKey;
  const activeShipmentId = activeShipment?.id;
  const activeEvents =
    eventsState.key === eventsKey && eventsState.list.length > 0
      ? eventsState.list
      : activeShipment?.events || [];

  // Tải toàn bộ hành trình của vận đơn đang chọn để hiển thị timeline ở panel Sub
  useEffect(() => {
    if (!eventsKey || !activeShipmentId) return undefined;
    let active = true;
    shippingApi
      .getShipment(activeShipmentId)
      .then((full) => {
        if (!active) return;
        const list = [...(full?.events || [])].sort(
          (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        );
        setEventsState({ key: eventsKey, list });
      })
      .catch(() => {
        if (active) setEventsState({ key: eventsKey, list: [] });
      });
    return () => {
      active = false;
    };
  }, [eventsKey, activeShipmentId]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Truck className="w-7 h-7 text-[#1A3A2C] dark:text-[#DEC47E]" />
            Quản Lý Giao Hàng Bưu Tá (MIVA Logistics)
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Tiếp nhận kiện hàng từ kho Vendor, luân chuyển qua Hub phân loại và trực tiếp giao tận
            tay khách hàng
          </p>
        </div>

        <button
          type="button"
          onClick={fetchShipments}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-[#131B17] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs transition cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#131B17] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Chờ điều phối
            </p>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
              {pendingCount}
            </p>
          </div>
          <div className="p-3 bg-amber-50 dark:bg-amber-500/15 rounded-xl text-amber-600 dark:text-amber-400">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#131B17] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Đang luân chuyển / Giao
            </p>
            <p className="text-2xl font-bold text-[#1A3A2C] dark:text-[#DEC47E] mt-1">
              {inTransitCount}
            </p>
          </div>
          <div className="p-3 bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 rounded-xl text-[#1A3A2C] dark:text-[#DEC47E]">
            <Truck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#131B17] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Giao thành công
            </p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {deliveredCount}
            </p>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-500/15 rounded-xl text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Main-Sub Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[13fr_8fr] gap-5 items-start">
        {/* MAIN: Danh sách vận đơn (cột rộng) */}
        <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {/* Tabs & Search */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
                {SHIPMENT_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                      activeTab === tab.key
                        ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                {shipments.length} vận đơn
              </span>
            </div>

            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã vận đơn, người nhận, ĐT..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]/25 focus:border-[#2A5C4A] dark:focus:border-[#C9A84C] bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder-slate-400"
              />
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="p-12 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1A3A2C] dark:text-[#DEC47E]" />
              Đang tải danh sách vận đơn...
            </div>
          ) : shipments.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <Truck className="w-10 h-10 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
              Không có kiện hàng nào trong danh mục này.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                    <th className="py-2.5 px-3.5">Vận đơn</th>
                    <th className="py-2.5 px-3">Đơn / Shop</th>
                    <th className="py-2.5 px-3">Người nhận</th>
                    <th className="py-2.5 px-3">Trạng thái</th>
                    <th className="py-2.5 px-3.5 text-right">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {shipments.map((s) => {
                    const isSelected = activeShipment?.id === s.id;
                    const cfg = getShipmentStatusConfig(s.status);
                    const storeName = s.order?.vendor?.storeName || 'Kho Tổng Miva';
                    const orderCodeShort = formatShortOrderCode(s.order?.orderCode || s.orderId);
                    const receiverName = s.receiverName || 'Khách hàng';
                    const receiverPhone = s.receiverPhone || '';

                    return (
                      <tr
                        key={s.id}
                        onClick={() => setActiveId(s.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#1A3A2C]/6 dark:bg-[#2A5C4A]/20'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 px-3.5 align-top">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isSelected ? 'bg-[#1A3A2C] dark:bg-[#DEC47E]' : 'bg-transparent'
                              }`}
                            />
                            <span className="font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              {s.trackingNumber}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div
                            className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                            title={s.order?.orderCode}
                          >
                            #{orderCodeShort}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                            {storeName}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="font-medium text-slate-800 dark:text-slate-100 truncate max-w-[140px]">
                            {receiverName}
                          </div>
                          {receiverPhone && (
                            <div className="text-[11px] text-slate-400 font-mono">
                              {receiverPhone}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${cfg.badge}`}
                          >
                            {cfg.label}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 align-top text-right text-[11px] text-slate-400 whitespace-nowrap">
                          {formatShipmentDateTime(s.updatedAt || s.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* SUB: Chi tiết vận đơn & Thao tác bưu tá */}
        <ShipmentSubPanel
          shipment={activeShipment}
          events={activeEvents}
          loadingEvents={loadingEvents}
          onOpenDetail={handleOpenDetail}
          onOpenUpdate={handleOpenUpdate}
          onOpenEscalate={handleOpenEscalate}
        />
      </div>

      <ShipmentUpdateModal
        isOpen={isUpdateOpen}
        shipment={selectedShipment}
        nextStatus={nextStatus}
        onChangeStatus={setNextStatus}
        locationText={locationText}
        onChangeLocation={setLocationText}
        descriptionText={descriptionText}
        onChangeDescription={setDescriptionText}
        failedReason={failedReason}
        onChangeFailedReason={setFailedReason}
        updating={updating}
        onClose={() => setIsUpdateOpen(false)}
        onSubmit={handleUpdateSubmit}
      />

      <ShipmentDetailModal
        isOpen={isDetailOpen}
        shipment={selectedShipment}
        onClose={() => setIsDetailOpen(false)}
      />

      <ShipmentEscalateModal
        shipment={escalateShipment}
        reason={escalateReason}
        onChangeReason={setEscalateReason}
        priority={escalatePriority}
        onChangePriority={setEscalatePriority}
        note={escalateNote}
        onChangeNote={setEscalateNote}
        escalating={escalating}
        onClose={() => setEscalateShipment(null)}
        onSubmit={handleEscalateSubmit}
      />
    </div>
  );
};
