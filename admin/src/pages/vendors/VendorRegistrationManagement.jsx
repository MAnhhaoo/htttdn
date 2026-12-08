import { useState, useEffect, useCallback } from 'react';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import {
  Search,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  RefreshCw,
  Store,
  ShieldCheck,
  Percent,
  Check,
  X,
} from 'lucide-react';
import { vendorsApi } from '../../api';
import { Button, Modal, PaginationFooter, useToast } from '../../components/ui';
import { formatPrice, formatDateOnly } from '../../utils/formatHelpers';

export default function VendorRegistrationManagement() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('pending');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [data, setData] = useState({
    list: [],
    totalItems: 0,
    totalPages: 1,
    counts: { pending: 0, renewals: 0, active: 0, expired: 0, rejected: 0 },
  });

  const filterKey = `${activeTab}|${debouncedSearch}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    if (page !== 1) setPage(1);
  }

  const requestKey = `${page}|${filterKey}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  // Main-Sub selected registration + Approve/Reject confirmation modals
  const [selectedVendorId, setSelectedVendorId] = useState(null);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);

  // Approve Form State
  const [approvePlan, setApprovePlan] = useState('1_year');
  const [approveNote, setApproveNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Reject Form State
  const [rejectReason, setRejectReason] = useState('');

  const fetchRegistrations = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    vendorsApi
      .getRegistrations({
        tab: activeTab,
        page,
        itemPerPage: 10,
        search: debouncedSearch || undefined,
      })
      .then((res) => {
        if (!active) return;
        const result = res.data?.data !== undefined ? res.data.data : res.data;
        if (result) {
          setData(result);
          const list = result.list || [];
          setSelectedVendorId((prevId) => {
            if (prevId && list.some((v) => v.id === prevId)) return prevId;
            return list[0]?.id || null;
          });
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Không thể tải danh sách hồ sơ đối tác');
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [activeTab, page, debouncedSearch, requestKey, toast]);

  const selectedVendor = data.list.find((v) => v.id === selectedVendorId) || data.list[0] || null;

  const openApproveModal = (vendor) => {
    setSelectedVendorId(vendor.id);
    setApprovePlan(vendor.renewalPlan || vendor.subscriptionPlan || '1_year');
    setApproveNote('');
    setApproveModalOpen(true);
  };

  const openRejectModal = (vendor) => {
    setSelectedVendorId(vendor.id);
    setRejectReason('');
    setRejectModalOpen(true);
  };

  const handleApprove = async () => {
    if (!selectedVendor) return;
    try {
      setSubmitting(true);
      await vendorsApi.approveRegistration(selectedVendor.id, {
        plan: approvePlan,
        note: approveNote,
      });
      toast.success('Đã phê duyệt hồ sơ đối tác thành công!');
      setApproveModalOpen(false);
      fetchRegistrations();
    } catch (err) {
      toast.error(`Phê duyệt thất bại: ${err.response?.data?.message || err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedVendor) return;
    if (!rejectReason.trim()) {
      toast.warning('Vui lòng nhập lý do từ chối');
      return;
    }
    try {
      setSubmitting(true);
      await vendorsApi.rejectRegistration(selectedVendor.id, {
        reason: rejectReason,
      });
      toast.success('Đã từ chối hồ sơ đối tác');
      setRejectModalOpen(false);
      fetchRegistrations();
    } catch (err) {
      toast.error(`Thao tác thất bại: ${err.response?.data?.message || err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateStr) => formatDateOnly(dateStr, 'Chưa có');

  const renderStatusPill = (vendor) => {
    const isExp = vendor.isExpired;
    if (vendor.approvalStatus === 'pending_approval') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
          <Clock className="w-3 h-3" /> Chờ duyệt mới
        </span>
      );
    }
    if (vendor.renewalRequested) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50">
          <RefreshCw className="w-3 h-3" /> Chờ gia hạn
        </span>
      );
    }
    if (vendor.approvalStatus === 'approved') {
      if (isExp) {
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50">
            <AlertTriangle className="w-3 h-3" /> Hết hạn
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
          <CheckCircle className="w-3 h-3" /> Hoạt động
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
        <XCircle className="w-3 h-3" /> Từ chối
      </span>
    );
  };

  const tabs = [
    { id: 'pending', label: 'Chờ duyệt hồ sơ mới', count: data.counts?.pending || 0 },
    { id: 'renewals', label: 'Yêu cầu gia hạn', count: data.counts?.renewals || 0 },
    { id: 'active', label: 'Đang hoạt động', count: data.counts?.active || 0 },
    { id: 'expired', label: 'Hết hạn / Tạm khóa', count: data.counts?.expired || 0 },
    { id: 'rejected', label: 'Đã từ chối', count: data.counts?.rejected || 0 },
  ];

  const selectedPlan = selectedVendor
    ? selectedVendor.renewalPlan || selectedVendor.subscriptionPlan || '1_year'
    : '1_year';
  const selectedFee = selectedVendor
    ? selectedVendor.subscriptionFee || (selectedPlan === '2_years' ? 2000000 : 1200000)
    : 0;
  const canApproveOrReject =
    selectedVendor &&
    (selectedVendor.approvalStatus === 'pending_approval' || selectedVendor.renewalRequested);

  return (
    <div className="space-y-5">
      {/* Title & Description */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
          <ShieldCheck className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
          Phê duyệt &amp; Quản lý Đăng ký Kinh doanh Đối tác
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Nhấn trực tiếp từng hồ sơ bên trái để xem thông tin chi tiết và phê duyệt / từ chối ngay bên phải
        </p>
      </div>

      {/* Tabs & Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm tên shop, đại diện, MST..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Main - Sub Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* MAIN PANEL: Registration List */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-[11px] uppercase">Gian hàng &amp; Gói</th>
                  <th className="py-2.5 px-3 text-[11px] uppercase text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={2} className="py-14 text-center text-slate-400 text-xs">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                      Đang tải dữ liệu hồ sơ đối tác...
                    </td>
                  </tr>
                ) : data.list.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-14 text-center text-slate-400 text-xs">
                      Không có hồ sơ nào trong mục này.
                    </td>
                  </tr>
                ) : (
                  data.list.map((vendor) => {
                    const isSelected = selectedVendor?.id === vendor.id;
                    const plan = vendor.renewalPlan || vendor.subscriptionPlan || '1_year';
                    const fee = vendor.subscriptionFee || (plan === '2_years' ? 2000000 : 1200000);
                    return (
                      <tr
                        key={vendor.id}
                        tabIndex={0}
                        onClick={() => setSelectedVendorId(vendor.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedVendorId(vendor.id);
                          }
                        }}
                        className={`transition-colors cursor-pointer border-l-[3px] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                          isSelected
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border-l-indigo-600 dark:border-l-indigo-400'
                            : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold shrink-0">
                              {vendor.avatarUrl ? (
                                <img src={vendor.avatarUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                              ) : (
                                <Store className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-xs text-slate-800 dark:text-slate-100 truncate">
                                {vendor.storeName || vendor.fullName}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {vendor.fullName} •{' '}
                                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                  {plan === '2_years' ? 'Gói 2 Năm' : 'Gói 1 Năm'} ({formatPrice(fee)})
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex flex-col items-end gap-1">
                            {renderStatusPill(vendor)}
                            {vendor.subscriptionExpiresAt && (
                              <span
                                className={`text-[10px] ${
                                  vendor.isExpired
                                    ? 'text-rose-500 font-semibold'
                                    : vendor.daysRemaining <= 30
                                      ? 'text-amber-500 font-semibold'
                                      : 'text-slate-400'
                                }`}
                              >
                                HSD: {formatDate(vendor.subscriptionExpiresAt)}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <PaginationFooter
            page={data.page || page}
            totalPages={data.totalPages}
            totalItems={data.totalItems}
            itemLabel="đối tác"
            onPageChange={setPage}
          />
        </div>

        {/* SUB PANEL: Inline Registration Detail */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] flex flex-col overflow-hidden">
          {!selectedVendor ? (
            <div className="flex flex-col items-center justify-center py-24 text-slate-400 text-sm">
              <ShieldCheck className="w-10 h-10 mb-2 opacity-30" />
              <span>Chọn một hồ sơ ở danh sách bên trái để xem chi tiết</span>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                    {selectedVendor.avatarUrl ? (
                      <img src={selectedVendor.avatarUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                    ) : (
                      <Store className="w-6 h-6" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-bold text-base text-slate-800 dark:text-white truncate">
                        {selectedVendor.storeName || selectedVendor.fullName}
                      </h2>
                      {renderStatusPill(selectedVendor)}
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {selectedVendor.vendorCode || selectedVendor.storeCode
                        ? `${selectedVendor.vendorCode || selectedVendor.storeCode} • ${selectedVendor.email}`
                        : selectedVendor.email}
                    </p>
                  </div>
                </div>

                {canApproveOrReject && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openApproveModal(selectedVendor)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" /> Phê duyệt
                    </button>
                    <button
                      type="button"
                      onClick={() => openRejectModal(selectedVendor)}
                      className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-semibold flex items-center gap-1 border border-rose-200 dark:border-rose-800/60 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" /> Từ chối
                    </button>
                  </div>
                )}
              </div>

              {/* Scrollable Detail Content */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
                {/* Package & Commission Highlight */}
                <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-slate-400 mb-0.5">Gói đăng ký &amp; Phí</div>
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      {selectedPlan === '2_years' ? 'Gói 2 Năm' : 'Gói 1 Năm'}
                    </div>
                    <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {formatPrice(selectedFee)}
                    </div>
                    {selectedVendor.renewalRequested && (
                      <span className="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 rounded">
                        Xin gia hạn {selectedVendor.renewalPlan === '2_years' ? '2 Năm' : '1 Năm'}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-slate-400 mb-0.5">Hoa hồng sàn</div>
                    <div className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Percent className="w-3.5 h-3.5" />{' '}
                      {Number(selectedVendor.commissionRate ?? 8).toFixed(2)}% (Toàn sàn)
                    </div>
                    <div className="text-[11px] text-slate-400">/ đơn giao thành công</div>
                  </div>
                  <div>
                    <div className="text-slate-400 mb-0.5">Hạn hoạt động</div>
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      {formatDate(selectedVendor.subscriptionExpiresAt)}
                    </div>
                    {selectedVendor.subscriptionExpiresAt && (
                      <div className="text-[11px] mt-0.5">
                        {selectedVendor.isExpired ? (
                          <span className="text-rose-500 font-semibold">Đã quá hạn</span>
                        ) : selectedVendor.daysRemaining <= 30 ? (
                          <span className="text-amber-500 font-semibold">
                            Còn {selectedVendor.daysRemaining} ngày
                          </span>
                        ) : (
                          <span className="text-slate-500">Còn {selectedVendor.daysRemaining} ngày</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700/60">
                    <div className="text-slate-400 mb-0.5">Người đại diện</div>
                    <div className="font-semibold text-slate-700 dark:text-slate-200">{selectedVendor.fullName}</div>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700/60">
                    <div className="text-slate-400 mb-0.5">Email liên hệ</div>
                    <div className="font-semibold text-slate-700 dark:text-slate-200 truncate">{selectedVendor.email}</div>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700/60">
                    <div className="text-slate-400 mb-0.5">Số điện thoại</div>
                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                      {selectedVendor.phone || 'Chưa cung cấp'}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700/60">
                    <div className="text-slate-400 mb-0.5">Mã số thuế</div>
                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                      {selectedVendor.taxId || 'Chưa cung cấp'}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700/60 sm:col-span-2">
                    <div className="text-slate-400 mb-0.5">Ngày đăng ký</div>
                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatDate(selectedVendor.createdAt)}
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700/60 text-xs">
                  <div className="text-slate-400 mb-0.5">Địa chỉ kho hàng / kinh doanh</div>
                  <div className="font-medium text-slate-700 dark:text-slate-200">
                    {selectedVendor.address || 'Chưa cập nhật địa chỉ'}
                  </div>
                </div>

                {selectedVendor.approvedBy && (
                  <div className="p-3 bg-indigo-50/50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 rounded-xl text-xs space-y-1">
                    <div className="text-indigo-900 dark:text-indigo-200 font-semibold">
                      Lịch sử phê duyệt gần nhất:
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      Người duyệt:{' '}
                      <strong>
                        {/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(selectedVendor.approvedBy))
                          ? 'Quản trị viên hệ thống'
                          : selectedVendor.approvedBy}
                      </strong>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      Thời gian: {formatDate(selectedVendor.approvedAt)}
                    </div>
                  </div>
                )}

                {selectedVendor.rejectedReason && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/60 rounded-xl text-xs space-y-1">
                    <div className="text-rose-900 dark:text-rose-200 font-semibold">Lý do từ chối:</div>
                    <div className="text-rose-700 dark:text-rose-300">{selectedVendor.rejectedReason}</div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modal Approve Confirmation */}
      {approveModalOpen && selectedVendor && (
        <Modal
          isOpen={approveModalOpen}
          onClose={() => setApproveModalOpen(false)}
          title={`Phê duyệt đối tác: ${selectedVendor.storeName || selectedVendor.fullName}`}
        >
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/90 border border-slate-200/60 dark:border-slate-700/60 rounded-xl text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div>
                <strong className="text-slate-700 dark:text-slate-200">Gian hàng:</strong>{' '}
                {selectedVendor.storeName || selectedVendor.fullName}
              </div>
              <div>
                <strong className="text-slate-700 dark:text-slate-200">Người đại diện:</strong>{' '}
                {selectedVendor.fullName} ({selectedVendor.email})
              </div>
              <div>
                <strong className="text-slate-700 dark:text-slate-200">Mã số thuế:</strong>{' '}
                {selectedVendor.taxId || 'Chưa cung cấp'}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 uppercase">
                Gói đăng ký thời hạn
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setApprovePlan('1_year')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setApprovePlan('1_year');
                    }
                  }}
                  className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${
                    approvePlan === '1_year'
                      ? 'border-indigo-600 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/50 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="font-bold text-sm text-slate-900 dark:text-white">Gói 1 Năm</div>
                  <div className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold mt-1">1.200.000 ₫</div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setApprovePlan('2_years')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setApprovePlan('2_years');
                    }
                  }}
                  className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${
                    approvePlan === '2_years'
                      ? 'border-indigo-600 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/50 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="font-bold text-sm text-slate-900 dark:text-white">Gói 2 Năm</div>
                  <div className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold mt-1">2.000.000 ₫</div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 uppercase">
                Ghi chú phê duyệt (tùy chọn)
              </label>
              <textarea
                rows={2}
                placeholder="Ví dụ: Đã đối soát thanh toán phí qua ngân hàng, hồ sơ hợp lệ..."
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button variant="secondary" onClick={() => setApproveModalOpen(false)}>
                Hủy bỏ
              </Button>
              <Button onClick={handleApprove} disabled={submitting}>
                {submitting ? 'Đang xử lý...' : 'Xác nhận Phê duyệt & Kích hoạt'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Reject Confirmation */}
      {rejectModalOpen && selectedVendor && (
        <Modal
          isOpen={rejectModalOpen}
          onClose={() => setRejectModalOpen(false)}
          title={`Từ chối hồ sơ đối tác: ${selectedVendor.storeName || selectedVendor.fullName}`}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Vui lòng nhập lý do từ chối hồ sơ đăng ký hoặc yêu cầu gia hạn của đối tác để phản hồi qua email/thông báo:
            </p>

            <textarea
              rows={3}
              placeholder="Ví dụ: Chưa hoàn tất thanh toán phí thường niên, thông tin người đại diện chưa khớp với giấy tờ..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-colors"
            />

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button variant="secondary" onClick={() => setRejectModalOpen(false)}>
                Hủy bỏ
              </Button>
              <Button
                variant="danger"
                onClick={handleReject}
                disabled={submitting || !rejectReason.trim()}
              >
                {submitting ? 'Đang xử lý...' : 'Xác nhận Từ chối'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
