import { useState, useEffect, useCallback } from 'react';
import { Truck, Search, RefreshCw, CheckCircle2, Clock } from 'lucide-react';
import { useToast } from '@shared/components/ui';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import { shippingApi, ordersApi } from '../../api/axiosClient';
import { useAuth } from '../../contexts/AuthContext';
import ShipmentCard from './components/ShipmentCard';
import ShipmentUpdateModal, { getAllowedNextStatuses } from './components/ShipmentUpdateModal';
import ShipmentDetailModal from './components/ShipmentDetailModal';
import ShipmentEscalateModal from './components/ShipmentEscalateModal';

const SHIPMENT_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ tiếp nhận' },
  { key: 'assigned', label: 'Đã phân công' },
  { key: 'picking_up', label: 'Lấy hàng Vendor' },
  { key: 'in_transit', label: 'Luân chuyển Hub' },
  { key: 'out_for_delivery', label: 'Đang giao hàng' },
  { key: 'delivered', label: 'Thành công' },
  { key: 'failed', label: 'Sự cố' },
  { key: 'returned', label: 'Hoàn trả' },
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
  const [detailLoadingId, setDetailLoadingId] = useState(null);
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
    const allowedStatuses = getAllowedNextStatuses(shipment.status);
    const targetStatus =
      suggestedStatus && allowedStatuses.includes(suggestedStatus)
        ? suggestedStatus
        : allowedStatuses[0] || '';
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
    } else if (targetStatus === 'returned') {
      defaultLoc = 'Hub Logistics Nội bộ MIVA';
      defaultDesc = 'Hoàn trả kiện hàng về kho do giao không thành công';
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
    setSelectedShipment(shipment);
    setIsDetailOpen(true);
    setDetailLoadingId(shipment.id);
    try {
      const full = await shippingApi.getShipment(shipment.id);
      if (full) {
        setSelectedShipment(full);
      }
    } catch {
      toast.error('Không thể tải chi tiết vận đơn');
    } finally {
      setDetailLoadingId((prev) => (prev === shipment.id ? null : prev));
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
              Chờ tiếp nhận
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

      {/* Tabs & Search */}
      <div className="bg-white dark:bg-[#131B17] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-2 md:pb-0">
          {SHIPMENT_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white font-semibold shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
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

      {/* Shipments List */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-12 text-center text-slate-400 bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1A3A2C] dark:text-[#DEC47E]" />
            Đang tải danh sách vận đơn...
          </div>
        ) : shipments.length === 0 ? (
          <div className="p-12 text-center text-slate-400 bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800">
            <Truck className="w-10 h-10 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
            Không có kiện hàng nào trong danh mục này.
          </div>
        ) : (
          shipments.map((s) => (
            <ShipmentCard
              key={s.id}
              shipment={s}
              loadingDetail={detailLoadingId === s.id}
              onOpenDetail={handleOpenDetail}
              onOpenUpdate={handleOpenUpdate}
              onOpenEscalate={handleOpenEscalate}
            />
          ))
        )}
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
        loading={Boolean(detailLoadingId && detailLoadingId === selectedShipment?.id)}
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
