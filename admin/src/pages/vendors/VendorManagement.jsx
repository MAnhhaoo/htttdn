import { useState, useEffect, useCallback } from 'react';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import {
  Search,
  CheckCircle,
  XCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Store,
  DollarSign,
  Package,
  ShoppingCart,
  Ticket,
  Calendar,
  Percent,
  Building2,
  Mail,
  Phone,
  MapPin,
  ShieldCheck,
  X,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { usersApi, vendorsApi } from '../../api';
import { Button, Input, Select, Badge, PaginationFooter, useToast, useConfirm } from '../../components/ui';
import { formatPrice, formatDateOnly } from '../../utils/formatHelpers';

export default function VendorManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [vendors, setVendors] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  const filterKey = `${debouncedSearch}|${statusFilter}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    if (page !== 1) setPage(1);
  }

  const requestKey = `${page}|${filterKey}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  // Main-Sub selection state
  const [selectedVendorId, setSelectedVendorId] = useState(null);
  const [vendorDetailMap, setVendorDetailMap] = useState({});
  const [detailErrorMap, setDetailErrorMap] = useState({});
  const [detailReloadKey, setDetailReloadKey] = useState(0);
  const [activeDetailTab, setActiveDetailTab] = useState(null); // 'products' | 'orders' | 'vouchers' | null
  const [detailPage, setDetailPage] = useState(1);

  const fetchVendors = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const params = { page, itemPerPage: 10, role: 'vendor' };
    if (debouncedSearch) params.search = debouncedSearch;
    if (statusFilter) params.status = statusFilter;

    usersApi
      .getUsers(params)
      .then((res) => {
        if (!active) return;
        const data = res.data?.data !== undefined ? res.data.data : res.data;
        const list = data.list || [];
        setVendors(list);
        setTotalPages(data.totalPages || 1);
        setTotalItems(data.totalItems || 0);
        setSelectedVendorId((prevId) => {
          if (prevId && list.some((v) => v.id === prevId)) return prevId;
          return list[0]?.id || null;
        });
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Không thể tải danh sách cửa hàng đối tác');
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [page, debouncedSearch, statusFilter, requestKey, toast]);

  const detailCacheKey = selectedVendorId ? `${selectedVendorId}|${detailReloadKey}` : '';
  const selectedListVendor = vendors.find((v) => v.id === selectedVendorId) || null;
  const enrichedVendor = detailCacheKey ? vendorDetailMap[detailCacheKey] : null;
  const detailError = detailCacheKey ? detailErrorMap[detailCacheKey] : null;
  const selectedVendor = enrichedVendor || selectedListVendor;
  const loadingDetail = Boolean(selectedVendorId && !enrichedVendor && !detailError);

  useEffect(() => {
    if (!selectedVendorId || vendorDetailMap[detailCacheKey] || detailErrorMap[detailCacheKey]) return;
    let active = true;
    vendorsApi
      .getVendor(selectedVendorId)
      .then((res) => {
        if (!active) return;
        const enriched = res.data?.data !== undefined ? res.data.data : res.data;
        if (enriched) {
          setVendorDetailMap((prev) => ({ ...prev, [detailCacheKey]: enriched }));
        } else {
          setDetailErrorMap((prev) => ({
            ...prev,
            [detailCacheKey]: 'Không tìm thấy dữ liệu chi tiết cửa hàng.',
          }));
        }
      })
      .catch((err) => {
        if (active) {
          const errMsg = err.response?.data?.message || 'Không thể tải chi tiết cửa hàng';
          setDetailErrorMap((prev) => ({ ...prev, [detailCacheKey]: errMsg }));
          toast.error(errMsg);
        }
      });

    return () => {
      active = false;
    };
  }, [selectedVendorId, detailCacheKey, vendorDetailMap, detailErrorMap, toast]);

  const handleSelectVendor = (vendor) => {
    if (vendor.id !== selectedVendorId) {
      setSelectedVendorId(vendor.id);
      setActiveDetailTab(null);
      setDetailPage(1);
    }
  };

  const getVendorStatusMeta = (status) => {
    switch (status?.toLowerCase()) {
      case 'active':
        return { variant: 'success', label: 'Đang hoạt động' };
      case 'pending':
        return { variant: 'warning', label: 'Chờ duyệt' };
      case 'suspended':
        return { variant: 'error', label: 'Đình chỉ' };
      case 'inactive':
        return { variant: 'error', label: 'Tạm khóa' };
      default:
        return { variant: 'default', label: status || 'Không xác định' };
    }
  };

  const handleStatusChange = async (vendor, newStatus) => {
    const vendorName = vendor.storeName || vendor.fullName || 'cửa hàng này';
    const ok = await confirm(
      newStatus === 'active'
        ? `Bạn có chắc chắn muốn kích hoạt lại cửa hàng "${vendorName}"?`
        : `Bạn có chắc chắn muốn đình chỉ / tạm khóa cửa hàng "${vendorName}"? Cửa hàng sẽ ngừng hoạt động cho đến khi được kích hoạt lại.`,
    );
    if (!ok) return;

    try {
      await usersApi.updateUserStatus(vendor.id, newStatus);
      toast.success(newStatus === 'active' ? 'Đã kích hoạt cửa hàng đối tác' : 'Đã tạm khóa cửa hàng đối tác');
      fetchVendors();
      if (selectedVendorId === vendor.id) {
        setDetailReloadKey((k) => k + 1);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cập nhật trạng thái thất bại');
    }
  };

  const getProductStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'active':
        return { variant: 'success', label: 'Đang bán' };
      case 'inactive':
        return { variant: 'default', label: 'Tạm ẩn' };
      case 'draft':
        return { variant: 'warning', label: 'Bản nháp' };
      default:
        return { variant: 'default', label: status || '—' };
    }
  };

  const getOrderStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'delivered':
      case 'completed':
        return { variant: 'success', label: 'Giao thành công' };
      case 'shipping':
      case 'delivering':
        return { variant: 'info', label: 'Đang giao hàng' };
      case 'processing':
      case 'confirmed':
        return { variant: 'info', label: 'Đang xử lý' };
      case 'pending':
        return { variant: 'warning', label: 'Chờ xác nhận' };
      case 'cancelled':
        return { variant: 'error', label: 'Đã hủy' };
      default:
        return { variant: 'default', label: status || '—' };
    }
  };

  const getVoucherStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'active':
        return { variant: 'success', label: 'Đang áp dụng' };
      case 'inactive':
        return { variant: 'default', label: 'Tạm dừng' };
      case 'expired':
        return { variant: 'error', label: 'Hết hạn' };
      default:
        return { variant: 'default', label: status || '—' };
    }
  };

  const formatDate = (dateStr) => formatDateOnly(dateStr, 'Chưa có');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <Store className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            Quản lý Đối tác Cửa hàng (Vendors)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Tổng số {totalItems} cửa hàng đối tác • Nhấn trực tiếp từng cửa hàng bên trái để xem chi tiết hồ sơ &amp; số liệu bên phải
          </p>
        </div>
      </div>

      {/* Main - Sub Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* MAIN PANEL: Vendor List */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          {/* Filter Bar */}
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                placeholder="Tìm mã shop (VND-...), tên shop, email, MST..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                inputClassName="pl-9"
              />
            </div>
            <Select
              options={[
                { value: '', label: 'Tất cả trạng thái' },
                { value: 'active', label: 'Đang hoạt động' },
                { value: 'inactive', label: 'Đình chỉ / Tạm khóa' },
              ]}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full"
            />
          </div>

          {/* Compact Clickable Table */}
          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" />
                <span className="ml-2 text-xs text-slate-500">Đang tải danh sách đối tác...</span>
              </div>
            ) : vendors.length === 0 ? (
              <div className="text-center py-16 text-sm text-slate-500 dark:text-slate-400">
                Không tìm thấy cửa hàng đối tác nào phù hợp.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400">
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase">Cửa hàng / Đối tác</th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold uppercase text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                  {vendors.map((vendor) => {
                    const isSelected = selectedVendorId === vendor.id;
                    const code = vendor.vendorCode || vendor.storeCode || `VND-${vendor.id.slice(0, 8).toUpperCase()}`;
                    const statusMeta = getVendorStatusMeta(vendor.status);
                    return (
                      <tr
                        key={vendor.id}
                        tabIndex={0}
                        onClick={() => handleSelectVendor(vendor)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectVendor(vendor);
                          }
                        }}
                        className={`transition-colors cursor-pointer border-l-[3px] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                          isSelected
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border-l-indigo-600 dark:border-l-indigo-400'
                            : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900/50 flex items-center justify-center font-bold text-indigo-600 dark:text-indigo-400 shrink-0 text-xs">
                              {vendor.avatarUrl ? (
                                <img src={vendor.avatarUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                              ) : (
                                (vendor.storeName || vendor.fullName)?.charAt(0) || 'V'
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                  {vendor.storeName || vendor.fullName}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 mt-0.5">
                                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                                  {code}
                                </span>
                                <span className="truncate">{vendor.email}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <Badge variant={statusMeta.variant} className="text-[10px]">
                              {statusMeta.label}
                            </Badge>
                            {vendor.status === 'inactive' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                icon={CheckCircle}
                                className="text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 !p-1"
                                onClick={() => handleStatusChange(vendor, 'active')}
                                title="Kích hoạt gian hàng"
                                aria-label="Kích hoạt gian hàng"
                              />
                            )}
                            {vendor.status === 'active' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                icon={XCircle}
                                className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 !p-1"
                                onClick={() => handleStatusChange(vendor, 'inactive')}
                                title="Đình chỉ / Tạm khóa"
                                aria-label="Đình chỉ / Tạm khóa gian hàng"
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <PaginationFooter
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            itemLabel="vendor"
            onPageChange={setPage}
          />
        </div>

        {/* SUB PANEL: Inline Vendor Detail */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] flex flex-col overflow-hidden">
          {!selectedVendor ? (
            <div className="flex flex-col items-center justify-center py-24 text-slate-400 text-sm">
              <Store className="w-10 h-10 mb-2 opacity-30" />
              <span>Chọn một cửa hàng ở danh sách bên trái để xem chi tiết</span>
            </div>
          ) : (
            <>
              {/* Sticky Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-lg shrink-0">
                    {selectedVendor.avatarUrl ? (
                      <img src={selectedVendor.avatarUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                    ) : (
                      <Store className="w-6 h-6" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-bold text-base text-slate-800 dark:text-slate-100 truncate">
                        {selectedVendor.storeName || selectedVendor.fullName}
                      </h2>
                      <Badge variant={getVendorStatusMeta(selectedVendor.status).variant}>
                        {getVendorStatusMeta(selectedVendor.status).label}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
                      <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-600 dark:text-slate-300">
                        {selectedVendor.vendorCode || selectedVendor.storeCode || `VND-${selectedVendor.id.slice(0, 8).toUpperCase()}`}
                      </span>
                      <span>
                        MST: <strong className="text-slate-600 dark:text-slate-300">{selectedVendor.taxId || 'Chưa có'}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  {selectedVendor.status === 'active' ? (
                    <Button
                      variant="danger"
                      size="sm"
                      icon={XCircle}
                      onClick={() => handleStatusChange(selectedVendor, 'inactive')}
                    >
                      Đình chỉ
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={CheckCircle}
                      onClick={() => handleStatusChange(selectedVendor, 'active')}
                    >
                      Kích hoạt
                    </Button>
                  )}
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
                {loadingDetail ? (
                  <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                    <Loader2 className="w-7 h-7 animate-spin text-indigo-600 dark:text-indigo-400 mb-2" />
                    <span className="text-xs">Đang tải thông tin chi tiết và số liệu kinh doanh...</span>
                  </div>
                ) : detailError ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center space-y-3">
                    <div className="w-11 h-11 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        Không thể tải chi tiết cửa hàng
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                        {detailError}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      icon={RefreshCw}
                      onClick={() => setDetailReloadKey((k) => k + 1)}
                    >
                      Thử lại
                    </Button>
                  </div>
                ) : (
                  <>
                    {/* Performance Metrics Strip */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                          Thống kê kinh doanh thực tế
                        </h4>
                        <span className="text-[11px] text-slate-400 italic">
                          Bấm từng mục để xem danh sách bên dưới
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                          <div className="text-slate-400 text-xs flex items-center gap-1 mb-1">
                            <DollarSign className="w-3.5 h-3.5 text-emerald-500" /> Doanh số
                          </div>
                          <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 truncate">
                            {formatPrice(selectedVendor.totalRevenue)}
                          </div>
                        </div>

                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setActiveDetailTab(activeDetailTab === 'products' ? null : 'products');
                            setDetailPage(1);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveDetailTab(activeDetailTab === 'products' ? null : 'products');
                              setDetailPage(1);
                            }
                          }}
                          className={`p-3 rounded-xl border transition-all cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                            activeDetailTab === 'products'
                              ? 'bg-indigo-50/80 dark:bg-indigo-950/60 border-indigo-500 ring-2 ring-indigo-400/30 shadow-xs'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-100 dark:border-slate-800 hover:border-indigo-300'
                          }`}
                        >
                          <div className="text-slate-400 text-xs flex items-center justify-between gap-1 mb-1">
                            <span className="flex items-center gap-1">
                              <Package className="w-3.5 h-3.5 text-indigo-500" /> Sản phẩm
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                            {selectedVendor.stats?.productCount ?? (selectedVendor.products?.length || 0)}{' '}
                            <span className="text-xs font-normal text-slate-400">SP</span>
                          </div>
                        </div>

                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setActiveDetailTab(activeDetailTab === 'orders' ? null : 'orders');
                            setDetailPage(1);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveDetailTab(activeDetailTab === 'orders' ? null : 'orders');
                              setDetailPage(1);
                            }
                          }}
                          className={`p-3 rounded-xl border transition-all cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2A5C4A] ${
                            activeDetailTab === 'orders'
                              ? 'bg-[#EEF5F1]/80 dark:bg-[#1A3A2C]/60 border-[#2A5C4A] ring-2 ring-[#2A5C4A]/30 shadow-xs'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-100 dark:border-slate-800 hover:border-[#2A5C4A]/50'
                          }`}
                        >
                          <div className="text-slate-400 text-xs flex items-center justify-between gap-1 mb-1">
                            <span className="flex items-center gap-1">
                              <ShoppingCart className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#6BB392]" /> Đơn hàng
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                            {selectedVendor.stats?.orderCount ?? (selectedVendor.orders?.length || 0)}{' '}
                            <span className="text-xs font-normal text-slate-400">đơn</span>
                          </div>
                        </div>

                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setActiveDetailTab(activeDetailTab === 'vouchers' ? null : 'vouchers');
                            setDetailPage(1);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveDetailTab(activeDetailTab === 'vouchers' ? null : 'vouchers');
                              setDetailPage(1);
                            }
                          }}
                          className={`p-3 rounded-xl border transition-all cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                            activeDetailTab === 'vouchers'
                              ? 'bg-amber-50/80 dark:bg-amber-950/60 border-amber-500 ring-2 ring-amber-400/30 shadow-xs'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-100 dark:border-slate-800 hover:border-amber-300'
                          }`}
                        >
                          <div className="text-slate-400 text-xs flex items-center justify-between gap-1 mb-1">
                            <span className="flex items-center gap-1">
                              <Ticket className="w-3.5 h-3.5 text-amber-500" /> Voucher
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                            {selectedVendor.stats?.voucherCount ?? (selectedVendor.vouchers?.length || 0)}{' '}
                            <span className="text-xs font-normal text-slate-400">mã</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Dynamic Drilldown Section */}
                    {(() => {
                      if (!activeDetailTab) return null;

                      const currentList =
                        activeDetailTab === 'products'
                          ? selectedVendor.products || []
                          : activeDetailTab === 'orders'
                            ? selectedVendor.orders || []
                            : activeDetailTab === 'vouchers'
                              ? selectedVendor.vouchers || []
                              : [];

                      const ITEMS_PER_PAGE = 8;
                      const totalDetailItems = currentList.length;
                      const totalDetailPages = Math.ceil(totalDetailItems / ITEMS_PER_PAGE) || 1;
                      const paginatedDetailItems = currentList.slice(
                        (detailPage - 1) * ITEMS_PER_PAGE,
                        detailPage * ITEMS_PER_PAGE,
                      );

                      return (
                        <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                            <h4 className="font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider">
                              {activeDetailTab === 'products' && `Sản phẩm của shop (${totalDetailItems})`}
                              {activeDetailTab === 'orders' && `Đơn hàng của shop (${totalDetailItems})`}
                              {activeDetailTab === 'vouchers' && `Mã khuyến mãi của shop (${totalDetailItems})`}
                            </h4>
                            <button
                              type="button"
                              onClick={() => setActiveDetailTab(null)}
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
                              title="Thu gọn"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {activeDetailTab === 'products' &&
                            (currentList.length === 0 ? (
                              <div className="py-6 text-center text-slate-400 text-xs">
                                Gian hàng này chưa có sản phẩm nào được đăng tải.
                              </div>
                            ) : (
                              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 uppercase font-semibold text-[10px] border-b border-slate-200 dark:border-slate-800">
                                    <tr>
                                      <th className="px-3 py-2">Sản phẩm</th>
                                      <th className="px-3 py-2">Loại sản phẩm</th>
                                      <th className="px-3 py-2">Giá</th>
                                      <th className="px-3 py-2 text-center">Kho</th>
                                      <th className="px-3 py-2 text-center">Trạng thái</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                    {paginatedDetailItems.map((prod) => {
                                      const badge = getProductStatusBadge(prod.status);
                                      const priceText =
                                        prod.minPrice === prod.maxPrice
                                          ? formatPrice(prod.minPrice)
                                          : `${formatPrice(prod.minPrice)} - ${formatPrice(prod.maxPrice)}`;
                                      return (
                                        <tr key={prod.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                          <td className="px-3 py-2">
                                            <div className="flex items-center gap-2">
                                              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-700">
                                                {prod.thumbnail ? (
                                                  <img src={prod.thumbnail} alt="" className="w-full h-full object-cover" />
                                                ) : (
                                                  <Package className="w-3.5 h-3.5 text-slate-400" />
                                                )}
                                              </div>
                                              <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[180px]" title={prod.name}>
                                                {prod.name}
                                              </span>
                                            </div>
                                          </td>
                                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{prod.categoryName}</td>
                                          <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap">{priceText}</td>
                                          <td className="px-3 py-2 text-center font-semibold">{prod.totalStock}</td>
                                          <td className="px-3 py-2 text-center">
                                            <Badge variant={badge.variant}>{badge.label}</Badge>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            ))}

                          {activeDetailTab === 'orders' &&
                            (currentList.length === 0 ? (
                              <div className="py-6 text-center text-slate-400 text-xs">
                                Gian hàng này chưa có đơn hàng nào phát sinh.
                              </div>
                            ) : (
                              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 uppercase font-semibold text-[10px] border-b border-slate-200 dark:border-slate-800">
                                    <tr>
                                      <th className="px-3 py-2">Mã đơn</th>
                                      <th className="px-3 py-2">Khách hàng</th>
                                      <th className="px-3 py-2 text-right">Tổng tiền</th>
                                      <th className="px-3 py-2">Ngày đặt</th>
                                      <th className="px-3 py-2 text-center">Trạng thái</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                    {paginatedDetailItems.map((ord) => {
                                      const badge = getOrderStatusBadge(ord.status);
                                      return (
                                        <tr key={ord.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                          <td className="px-3 py-2 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                            {ord.orderCode || ord.id?.slice(-8)}
                                          </td>
                                          <td className="px-3 py-2">
                                            <div className="font-semibold text-slate-800 dark:text-slate-100">{ord.customerName}</div>
                                          </td>
                                          <td className="px-3 py-2 text-right font-bold text-emerald-600 whitespace-nowrap">
                                            {formatPrice(ord.totalAmount)}
                                          </td>
                                          <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{formatDate(ord.createdAt)}</td>
                                          <td className="px-3 py-2 text-center">
                                            <Badge variant={badge.variant}>{badge.label}</Badge>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            ))}

                          {activeDetailTab === 'vouchers' &&
                            (currentList.length === 0 ? (
                              <div className="py-6 text-center text-slate-400 text-xs">
                                Gian hàng này chưa tạo mã khuyến mãi nào.
                              </div>
                            ) : (
                              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 uppercase font-semibold text-[10px] border-b border-slate-200 dark:border-slate-800">
                                    <tr>
                                      <th className="px-3 py-2">Mã Voucher</th>
                                      <th className="px-3 py-2">Mức giảm</th>
                                      <th className="px-3 py-2 text-center">Lượt dùng</th>
                                      <th className="px-3 py-2">HSD</th>
                                      <th className="px-3 py-2 text-center">Trạng thái</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                    {paginatedDetailItems.map((v) => {
                                      const badge = getVoucherStatusBadge(v.status);
                                      const discountDesc =
                                        v.discountType === 'percentage'
                                          ? `${v.discountValue}%`
                                          : formatPrice(v.discountValue);
                                      return (
                                        <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                          <td className="px-3 py-2">
                                            <span className="font-mono font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800 text-[11px]">
                                              {v.code}
                                            </span>
                                          </td>
                                          <td className="px-3 py-2 font-bold text-amber-600 whitespace-nowrap">{discountDesc}</td>
                                          <td className="px-3 py-2 text-center">
                                            {v.usedQuantity || 0} / {v.quantity ?? '∞'}
                                          </td>
                                          <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{formatDate(v.endDate)}</td>
                                          <td className="px-3 py-2 text-center">
                                            <Badge variant={badge.variant}>{badge.label}</Badge>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            ))}

                          {totalDetailItems > ITEMS_PER_PAGE && (
                            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                              <span>
                                Trang <strong>{detailPage}</strong> / {totalDetailPages} ({totalDetailItems} mục)
                              </span>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  icon={ChevronLeft}
                                  disabled={detailPage <= 1}
                                  onClick={() => setDetailPage((p) => Math.max(1, p - 1))}
                                >
                                  Trước
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  icon={ChevronRight}
                                  disabled={detailPage >= totalDetailPages}
                                  onClick={() => setDetailPage((p) => Math.min(totalDetailPages, p + 1))}
                                >
                                  Sau
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Subscription & Commission Card */}
                    <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-indigo-900 dark:text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Gói kinh doanh &amp; Phí sàn
                        </span>
                        <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300">
                          {selectedVendor.subscriptionPlan === '2_years' ? 'Gói 2 Năm' : 'Gói 1 Năm'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block mb-0.5">Phí duy trì:</span>
                          <strong className="text-slate-800 dark:text-slate-200">
                            {formatPrice(
                              selectedVendor.subscriptionFee ||
                                (selectedVendor.subscriptionPlan === '2_years' ? 2000000 : 1200000),
                            )}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">Chiết khấu sàn:</span>
                          <strong className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-0.5">
                            <Percent className="w-3 h-3" />
                            {selectedVendor.commissionRate || 8.0}%
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">Hạn kinh doanh:</span>
                          <strong className="text-slate-800 dark:text-slate-200">
                            {formatDate(selectedVendor.subscriptionExpiresAt)}
                          </strong>
                          {selectedVendor.daysRemaining !== null && selectedVendor.daysRemaining !== undefined && (
                            <span
                              className={`block text-[10px] mt-0.5 ${
                                selectedVendor.isExpired ? 'text-rose-500 font-bold' : 'text-slate-500'
                              }`}
                            >
                              {selectedVendor.isExpired ? 'Đã quá hạn' : `Còn ${selectedVendor.daysRemaining} ngày`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Legal & Contact Info */}
                    <div>
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                        Thông tin Pháp lý &amp; Liên hệ
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-0.5">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5" /> Người đại diện
                          </span>
                          <strong className="text-slate-800 dark:text-slate-200 block">{selectedVendor.fullName}</strong>
                        </div>
                        <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-0.5">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5" /> Email đăng nhập
                          </span>
                          <strong className="text-slate-800 dark:text-slate-200 block truncate">{selectedVendor.email}</strong>
                        </div>
                        <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-0.5">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5" /> Số điện thoại
                          </span>
                          <strong className="text-slate-800 dark:text-slate-200 block">
                            {selectedVendor.phone || 'Chưa cập nhật'}
                          </strong>
                        </div>
                        <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-0.5">
                          <span className="text-slate-400 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" /> Ngày gia nhập sàn
                          </span>
                          <strong className="text-slate-800 dark:text-slate-200 block">
                            {formatDate(selectedVendor.createdAt)}
                          </strong>
                        </div>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl mt-2.5 text-xs">
                        <span className="text-slate-400 flex items-center gap-1.5 mb-0.5">
                          <MapPin className="w-3.5 h-3.5" /> Địa chỉ kinh doanh / kho lấy hàng
                        </span>
                        <div className="font-medium text-slate-700 dark:text-slate-300">
                          {selectedVendor.address || 'Chưa cập nhật địa chỉ'}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
