import { useState, useEffect, useCallback } from 'react';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import {
  Truck,
  Search,
  RefreshCw,
  UserCheck,
  CheckCircle2,
  Clock,
  MapPin,
  User,
  Phone,
  Package,
  Shuffle,
} from 'lucide-react';
import { shippingApi, employeesApi } from '../../api';
import {
  formatShortOrderCode,
  getShipmentBadgeVariant,
  getShipmentStatusText,
} from '../../utils/orderHelpers';
import { Button, Input, Modal, Badge, PaginationFooter, useToast, useConfirm } from '../../components/ui';

export default function ShippingManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [shipments, setShipments] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [shipmentCounts, setShipmentCounts] = useState({
    total: 0,
    pending: 0,
    inTransit: 0,
    delivered: 0,
  });

  // Filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [statusFilter, setStatusFilter] = useState('');

  const filterKey = `${debouncedSearch}|${statusFilter}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    if (page !== 1) setPage(1);
  }

  const requestKey = `${page}|${filterKey}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  // Modals state
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isUpdateOpen, setIsUpdateOpen] = useState(false);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  // Assignment form
  const [employees, setEmployees] = useState([]);
  const [selectedCarrierId, setSelectedCarrierId] = useState('');
  const [carrierType, setCarrierType] = useState('employee');
  const [assignNotes, setAssignNotes] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [randomAssigning, setRandomAssigning] = useState(false);

  // Status update form
  const [updateStatusVal, setUpdateStatusVal] = useState('in_transit');
  const [updateLocation, setUpdateLocation] = useState('');
  const [updateDescription, setUpdateDescription] = useState('');
  const [failedReason, setFailedReason] = useState('');
  const [updating, setUpdating] = useState(false);

  // Fetch employees for assignment dropdown
  useEffect(() => {
    let active = true;
    employeesApi
      .getEmployees({ itemPerPage: 100, status: 'active' })
      .then((res) => {
        if (active) setEmployees(res.data?.list || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const fetchShipments = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const params = {
      page,
      itemPerPage: 10,
      ...(debouncedSearch ? { q: debouncedSearch } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
    };

    shippingApi
      .getShipments(params)
      .then((res) => {
        if (!active) return;
        const data = res.data?.data ?? res.data ?? res;
        const list = data.list || [];
        setShipments(list);
        setTotalItems(data.totalItems || 0);
        setTotalPages(data.totalPages || 1);

        const srvSummary = data.summary || res.summary || data.counts || {};
        const fallbackPending = list.filter((s) => s.status === 'pending').length;
        const fallbackInTransit = list.filter(
          (s) =>
            s.status === 'in_transit' ||
            s.status === 'out_for_delivery' ||
            s.status === 'picking_up' ||
            s.status === 'assigned',
        ).length;
        const fallbackDelivered = list.filter((s) => s.status === 'delivered').length;

        setShipmentCounts({
          total: data.countTotal ?? srvSummary.total ?? data.totalItems ?? list.length,
          pending: data.countPending ?? srvSummary.pending ?? fallbackPending,
          inTransit: data.countInTransit ?? srvSummary.inTransit ?? fallbackInTransit,
          delivered: data.countDelivered ?? srvSummary.delivered ?? fallbackDelivered,
        });
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Không thể tải danh sách vận đơn');
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [page, debouncedSearch, statusFilter, requestKey, toast]);

  useEffect(() => {
    window.addEventListener('miva:shipping', fetchShipments);
    return () => window.removeEventListener('miva:shipping', fetchShipments);
  }, [fetchShipments]);

  // Open Assign Modal
  const handleOpenAssign = (shipment) => {
    setSelectedShipment(shipment);
    setSelectedCarrierId(shipment.carrierId || (employees[0]?.id || ''));
    setCarrierType(shipment.carrierType || 'employee');
    setAssignNotes('');
    setIsAssignOpen(true);
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCarrierId) {
      toast.warning('Vui lòng chọn nhân viên điều phối');
      return;
    }
    try {
      setAssigning(true);
      await shippingApi.assignCarrier(selectedShipment.id, {
        carrierId: selectedCarrierId,
        carrierType,
        notes: assignNotes,
      });
      toast.success('Đã phân công nhân viên điều phối thành công');
      setIsAssignOpen(false);
      fetchShipments();
    } catch (err) {
      toast.error(`Lỗi phân công: ${err.response?.data?.message || err.message}`);
    } finally {
      setAssigning(false);
    }
  };

  // Random Assign Single
  const handleRandomAssignSingle = async (shipmentId) => {
    try {
      setRandomAssigning(true);
      const res = await shippingApi.randomAssignCarrier(shipmentId);
      toast.success(res.data?.message || 'Đã phân công ngẫu nhiên nhân viên vận chuyển thành công!');
      if (isAssignOpen) setIsAssignOpen(false);
      fetchShipments();
    } catch (err) {
      toast.error(`Lỗi phân công ngẫu nhiên: ${err.response?.data?.message || err.message}`);
    } finally {
      setRandomAssigning(false);
    }
  };

  // Random Assign All
  const handleRandomAssignAll = async () => {
    const ok = await confirm(
      'Hệ thống sẽ chọn ngẫu nhiên các nhân sự thuộc Phòng Vận chuyển & Giao nhận để phân công cho tất cả vận đơn chưa có người phụ trách. Bạn có chắc chắn muốn thực hiện?',
    );
    if (!ok) return;
    try {
      setRandomAssigning(true);
      const res = await shippingApi.randomAssignAll();
      toast.success(res.data?.message || 'Đã phân công ngẫu nhiên thành công cho tất cả vận đơn!');
      fetchShipments();
    } catch (err) {
      toast.error(`Lỗi phân công ngẫu nhiên: ${err.response?.data?.message || err.message}`);
    } finally {
      setRandomAssigning(false);
    }
  };

  // Open Update Status Modal
  const handleOpenUpdate = (shipment) => {
    setSelectedShipment(shipment);
    setUpdateStatusVal(shipment.status === 'pending' ? 'assigned' : shipment.status === 'assigned' ? 'picking_up' : 'in_transit');
    setUpdateLocation('Trung tâm Logistics MIVA');
    setUpdateDescription('');
    setFailedReason('');
    setIsUpdateOpen(true);
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    try {
      setUpdating(true);
      await shippingApi.updateStatus(selectedShipment.id, {
        status: updateStatusVal,
        location: updateLocation,
        description: updateDescription,
        failedReason: updateStatusVal === 'failed' ? failedReason : undefined,
      });
      toast.success('Đã cập nhật trạng thái vận đơn');
      setIsUpdateOpen(false);
      fetchShipments();
    } catch (err) {
      toast.error(`Lỗi cập nhật trạng thái: ${err.response?.data?.message || err.message}`);
    } finally {
      setUpdating(false);
    }
  };

  // Open Timeline Modal
  const handleOpenTimeline = async (shipment) => {
    setSelectedShipment(shipment);
    setIsTimelineOpen(true);
    setLoadingTimeline(true);
    try {
      const res = await shippingApi.getShipment(shipment.id);
      setSelectedShipment(res.data || res);
    } catch (err) {
      toast.error(`Lỗi tải chi tiết: ${err.response?.data?.message || err.message}`);
    } finally {
      setLoadingTimeline(false);
    }
  };

  // Server KPI counts (falling back safely if not provided by API)
  const totalCount = shipmentCounts.total;
  const pendingCount = shipmentCounts.pending;
  const inTransitCount = shipmentCounts.inTransit;
  const deliveredCount = shipmentCounts.delivered;

  return (
    <div className="space-y-6">
      {/* Top Banner / Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Truck className="w-7 h-7 text-blue-600" />
            Điều phối Vận chuyển Nội bộ (MIVA Logistics)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Quản lý vận đơn, điều phối nhân sự giao hàng và theo dõi hành trình kiện hàng thời gian thực.
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Button 
            variant="outline" 
            onClick={fetchShipments} 
            className="flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
          <Button
            onClick={handleRandomAssignAll}
            disabled={randomAssigning || loading}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
            title="Tự động phân công ngẫu nhiên nhân viên vận chuyển cho tất cả đơn chờ"
          >
            <Shuffle className={`w-4 h-4 ${randomAssigning ? 'animate-spin' : ''}`} />
            Phân công ngẫu nhiên tất cả
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Tổng vận đơn</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{totalCount}</p>
          </div>
          <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl text-blue-600">
            <Package className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Chờ điều phối</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{pendingCount}</p>
          </div>
          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl text-amber-600">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Đang luân chuyển & Giao</p>
            <p className="text-2xl font-bold text-cyan-600 mt-1">{inTransitCount}</p>
          </div>
          <div className="p-3 bg-cyan-50 dark:bg-cyan-950/40 rounded-xl text-cyan-600">
            <Truck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Giao thành công</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{deliveredCount}</p>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl text-emerald-600">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="flex-1 w-full flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã vận đơn, mã đơn, người nhận, SĐT..."
              className="w-full"
              inputClassName="pl-9 bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="sm:w-56">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="pending">Chờ tiếp nhận</option>
              <option value="assigned">Đã phân công</option>
              <option value="picking_up">Đang lấy hàng</option>
              <option value="in_transit">Đang luân chuyển</option>
              <option value="out_for_delivery">Đang giao hàng</option>
              <option value="delivered">Giao thành công</option>
              <option value="failed">Giao thất bại</option>
              <option value="returned">Đã hoàn hàng</option>
            </select>
          </div>
        </div>
      </div>

      {/* Shipments Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Mã Vận đơn & Đơn hàng</th>
                <th className="px-5 py-3.5 font-semibold">Gian hàng (Vendor)</th>
                <th className="px-5 py-3.5 font-semibold">Người nhận & Địa chỉ</th>
                <th className="px-5 py-3.5 font-semibold">Nhân sự vận chuyển</th>
                <th className="px-5 py-3.5 font-semibold">Trạng thái</th>
                <th className="px-5 py-3.5 font-semibold text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan="6" className="text-center py-12 text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                    Đang tải dữ liệu vận đơn...
                  </td>
                </tr>
              ) : shipments.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-12 text-slate-400">
                    <Truck className="w-10 h-10 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                    Không tìm thấy vận đơn nào phù hợp.
                  </td>
                </tr>
              ) : (
                shipments.map((s) => {
                  const isTerminal = s.status === 'delivered' || s.status === 'returned';
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-blue-600 dark:text-blue-400 font-mono text-xs">
                          {s.trackingNumber}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5" title={s.order?.orderCode}>
                          Đơn: <span className="font-mono font-medium text-slate-700 dark:text-slate-300">#{formatShortOrderCode(s.order?.orderCode || s.orderId)}</span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {s.order?.vendor?.storeName || 'Kho Tổng Miva'}
                        </div>
                        <div className="text-xs text-slate-400">
                          {s.order?.vendor?.fullName || 'Hệ thống MIVA'}
                        </div>
                      </td>

                      <td className="px-5 py-4 max-w-xs">
                        <div className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{s.receiverName || 'Khách hàng'}</span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{s.receiverPhone || 'N/A'}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5" title={s.shippingAddress}>
                          {s.shippingAddress}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        {s.carrier ? (
                          <div>
                            <div className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                              <UserCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                              <span>{s.carrier.fullName}</span>
                            </div>
                            <div className="text-xs text-slate-400 font-mono">
                              {s.carrier.employeeCode} {s.carrier.phone ? `• ${s.carrier.phone}` : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-full font-medium inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Chưa phân công
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <Badge variant={getShipmentBadgeVariant(s.status)}>
                          {getShipmentStatusText(s.status)}
                        </Badge>
                        {s.events?.[0] && (
                          <div className="text-[11px] text-slate-400 mt-1 truncate max-w-[180px]" title={s.events[0].description}>
                            {s.events[0].description}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRandomAssignSingle(s.id)}
                            disabled={randomAssigning || isTerminal}
                            className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            title={isTerminal ? 'Vận đơn đã kết thúc, không thể phân công' : 'Phân công ngẫu nhiên nhân viên vận chuyển'}
                            aria-label="Phân công ngẫu nhiên nhân viên vận chuyển"
                          >
                            <Shuffle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenAssign(s)}
                            disabled={isTerminal}
                            className="p-1.5 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            title={isTerminal ? 'Vận đơn đã kết thúc, không thể phân công' : 'Phân công nhân sự vận chuyển thủ công'}
                            aria-label="Phân công nhân sự vận chuyển thủ công"
                          >
                            <UserCheck className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenUpdate(s)}
                            disabled={isTerminal}
                            className="p-1.5 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            title={isTerminal ? 'Vận đơn đã kết thúc, không thể cập nhật trạng thái' : 'Cập nhật trạng thái & vị trí'}
                            aria-label="Cập nhật trạng thái và vị trí"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenTimeline(s)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                            title="Xem hành trình chi tiết"
                            aria-label="Xem hành trình chi tiết"
                          >
                            <MapPin className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <PaginationFooter
          page={page}
          totalPages={totalPages}
          totalItems={totalItems}
          itemLabel="vận đơn"
          onPageChange={setPage}
        />
      </div>

      {/* Modal 1: Assign Carrier Modal */}
      <Modal
        isOpen={isAssignOpen}
        onClose={() => setIsAssignOpen(false)}
        title={`Điều phối Vận đơn: ${selectedShipment?.trackingNumber}`}
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Chọn Nhân sự Giao nhận / Điều phối:
            </label>
            <select
              value={selectedCarrierId}
              onChange={(e) => setSelectedCarrierId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="">-- Chọn nhân sự vận chuyển --</option>
              {employees.map((emp) => {
                const isShipping = emp.department?.includes('Vận chuyển') || emp.department?.includes('Giao nhận');
                return (
                  <option key={emp.id} value={emp.id}>
                    {isShipping ? '🚚 ' : ''}{emp.fullName} ({emp.employeeCode}) - {emp.department || 'N/A'} - {emp.position || ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Loại phương thức vận chuyển:
            </label>
            <select
              value={carrierType}
              onChange={(e) => setCarrierType(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-blue-500"
            >
              <option value="employee">Đội ngũ Giao hàng Nội bộ MIVA</option>
              <option value="hub_express">Tuyến Hỏa tốc Nội bộ Hub</option>
              <option value="third_party">Đối tác liên kết (GHN/GHTK/ViettelPost)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Ghi chú điều phối:
            </label>
            <textarea
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
              placeholder="VD: Kiện hàng dễ vỡ, giao trước 17h, liên hệ bảo vệ trước khi tới..."
              rows={3}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-between items-center pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleRandomAssignSingle(selectedShipment.id)}
              disabled={randomAssigning}
              className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 flex items-center gap-1.5 text-xs"
              title="Chọn ngẫu nhiên một nhân viên thuộc Phòng Vận chuyển & Giao nhận"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Phân công ngẫu nhiên ngay
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" type="button" onClick={() => setIsAssignOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={assigning} className="bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white">
                {assigning ? 'Đang phân công...' : 'Xác nhận Điều phối'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Update Status Modal */}
      <Modal
        isOpen={isUpdateOpen}
        onClose={() => setIsUpdateOpen(false)}
        title={`Cập nhật Hành trình: ${selectedShipment?.trackingNumber}`}
      >
        <form onSubmit={handleUpdateSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Trạng thái tiếp theo:
            </label>
            <select
              value={updateStatusVal}
              onChange={(e) => setUpdateStatusVal(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium focus:ring-2 focus:ring-blue-500"
            >
              <option value="assigned">Đã phân công</option>
              <option value="picking_up">Đang lấy hàng tại kho Vendor</option>
              <option value="in_transit">Đang luân chuyển qua Hub phân loại</option>
              <option value="out_for_delivery">Đang trên đường giao người nhận</option>
              <option value="delivered">Đã giao thành công (Tự động thu tiền COD nếu có)</option>
              <option value="failed">Giao thất bại</option>
              <option value="returned">Hoàn hàng về kho</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Địa điểm cập nhật:
            </label>
            <Input
              value={updateLocation}
              onChange={(e) => setUpdateLocation(e.target.value)}
              placeholder="VD: Hub phân loại Tân Bình, Kho Vendor Ba Đình..."
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Mô tả chi tiết / Ghi chú sự kiện:
            </label>
            <Input
              value={updateDescription}
              onChange={(e) => setUpdateDescription(e.target.value)}
              placeholder="Để trống sẽ tự động áp dụng thông điệp chuẩn của hệ thống"
            />
          </div>

          {updateStatusVal === 'failed' && (
            <div>
              <label className="block text-xs font-semibold text-rose-600 mb-1.5">
                Lý do giao hàng thất bại:
              </label>
              <Input
                value={failedReason}
                onChange={(e) => setFailedReason(e.target.value)}
                placeholder="VD: Không gọi được khách hàng 3 lần, khách hẹn ngày khác..."
                required
              />
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="outline" type="button" onClick={() => setIsUpdateOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={updating} className="bg-amber-600 hover:bg-amber-700 text-white">
              {updating ? 'Đang lưu...' : 'Cập nhật Hành trình'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Timeline & Details Modal */}
      <Modal
        isOpen={isTimelineOpen}
        onClose={() => setIsTimelineOpen(false)}
        title={`Chi tiết Hành trình Vận đơn ${selectedShipment?.trackingNumber}`}
        maxWidth="max-w-3xl"
      >
        {selectedShipment && (
          <div className="space-y-6">
            {/* Overview Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <p className="text-slate-400 uppercase font-semibold text-[10px] tracking-wider">Thông tin đơn hàng</p>
                <p className="font-semibold text-slate-800 dark:text-white mt-1" title={selectedShipment.order?.orderCode}>Mã đơn: #{formatShortOrderCode(selectedShipment.order?.orderCode || selectedShipment.orderId)}</p>
                <p className="text-slate-500 mt-0.5">Kho Vendor: {selectedShipment.order?.vendor?.storeName || 'Miva Central'}</p>
              </div>
              <div>
                <p className="text-slate-400 uppercase font-semibold text-[10px] tracking-wider">Người nhận & Địa chỉ</p>
                <p className="font-semibold text-slate-800 dark:text-white mt-1">{selectedShipment.receiverName || 'Khách hàng'}</p>
                <p className="text-slate-500 mt-0.5">SĐT: {selectedShipment.receiverPhone || 'N/A'}</p>
                <p className="text-slate-500 mt-0.5 leading-relaxed">{selectedShipment.shippingAddress}</p>
              </div>
            </div>

            {/* Carrier Info */}
            <div className="flex items-center justify-between p-3.5 bg-blue-50/60 dark:bg-blue-950/30 rounded-xl border border-blue-100 dark:border-blue-900/50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-600 text-white rounded-lg">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-white">
                    Nhân viên vận chuyển: {selectedShipment.carrier?.fullName || 'Chưa chỉ định'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Mã NV: {selectedShipment.carrier?.employeeCode || 'N/A'} • ĐT: {selectedShipment.carrier?.phone || 'N/A'}
                  </p>
                </div>
              </div>
              <Badge variant={getShipmentBadgeVariant(selectedShipment.status)}>
                {getShipmentStatusText(selectedShipment.status)}
              </Badge>
            </div>

            {/* Events Timeline */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
                Nhật ký hành trình kiện hàng ({selectedShipment.events?.length || 0} mốc)
              </h3>
              {loadingTimeline ? (
                <div className="flex items-center justify-center py-8 text-xs text-slate-400">
                  <RefreshCw className="w-4 h-4 animate-spin mr-2 text-blue-600" />
                  Đang tải nhật ký hành trình chi tiết...
                </div>
              ) : (
                <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                  {selectedShipment.events && selectedShipment.events.length > 0 ? (
                    selectedShipment.events.map((ev, idx) => (
                      <div key={ev.id || idx} className="relative group">
                        <div className="absolute -left-6 top-1 w-3 h-3 rounded-full bg-blue-600 ring-4 ring-white dark:ring-slate-900" />
                        <div className="bg-white dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 shadow-xs">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs">
                              {ev.description}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono">
                              {new Date(ev.createdAt).toLocaleString('vi-VN')}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>{ev.location || 'Hub Vận Chuyển MIVA'}</span>
                            {ev.actorRole && (
                              <span className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded font-medium text-[10px]">
                                {ev.actorRole}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">Chưa có nhật ký hành trình được ghi nhận.</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button onClick={() => setIsTimelineOpen(false)}>Đóng</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
