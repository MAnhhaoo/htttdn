import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  Edit,
  Lock,
  Unlock,
  CalendarPlus,
  Plus,
  Loader2,
  Trash2,
  AlertTriangle,
  Ticket,
  Package,
  ReceiptText,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { ExtendEndDateModal } from '@shared/components/common/ExtendEndDateModal';
import { vouchersApi } from '../../api';
import { formatCurrency, formatDate } from '../../utils/formatHelpers';
import { Button, Badge, Modal, PaginationFooter, useToast, useConfirm } from '../../components/ui';
import VoucherFormModal from './VoucherFormModal';

export default function VoucherManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [vouchers, setVouchers] = useState([]);
  const [search, setSearch] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const loading = loadedKey !== reloadKey;

  const [page, setPage] = useState(1);
  const itemsPerPage = 10;

  // Main-Sub selection & usage cache
  const [selectedVoucherId, setSelectedVoucherId] = useState(null);
  const [usageMap, setUsageMap] = useState({});

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [voucherToEdit, setVoucherToEdit] = useState(null);

  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [voucherToExtend, setVoucherToExtend] = useState(null);

  const [voucherToDelete, setVoucherToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchVouchers = useCallback(async () => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    vouchersApi
      .getVouchers()
      .then((res) => {
        if (!active) return;
        const data = res.data?.list ? res.data.list : Array.isArray(res.data) ? res.data : [];
        setVouchers(data);
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Không thể tải danh sách voucher');
        }
      })
      .finally(() => {
        if (active) setLoadedKey(reloadKey);
      });
    return () => {
      active = false;
    };
  }, [reloadKey, toast]);

  const filteredVouchers = useMemo(() => {
    const q = search.toLowerCase();
    return vouchers.filter(
      (v) =>
        (v.code || '').toLowerCase().includes(q) ||
        (v.name || '').toLowerCase().includes(q) ||
        (v.categories || []).some((c) => (c.name || '').toLowerCase().includes(q)),
    );
  }, [vouchers, search]);

  const totalItems = filteredVouchers.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;

  const currentVouchers = useMemo(() => {
    const start = (page - 1) * itemsPerPage;
    return filteredVouchers.slice(start, start + itemsPerPage);
  }, [filteredVouchers, page, itemsPerPage]);

  const selectedVoucher =
    currentVouchers.find((v) => v.id === selectedVoucherId) ||
    filteredVouchers.find((v) => v.id === selectedVoucherId) ||
    currentVouchers[0] ||
    null;
  const activeVoucherId = selectedVoucher?.id || null;
  const usageCacheKey = activeVoucherId ? `${activeVoucherId}|${reloadKey}` : '';
  const usageEntry = usageCacheKey ? usageMap[usageCacheKey] : undefined;
  const loadingUsage = Boolean(activeVoucherId && usageEntry === undefined);

  useEffect(() => {
    if (!activeVoucherId || usageMap[usageCacheKey] !== undefined) return;
    let active = true;
    vouchersApi
      .getVoucherUsage(activeVoucherId)
      .then((res) => {
        if (!active) return;
        setUsageMap((prev) => ({ ...prev, [usageCacheKey]: { data: res?.data ?? res, error: '' } }));
      })
      .catch((err) => {
        if (!active) return;
        setUsageMap((prev) => ({
          ...prev,
          [usageCacheKey]: {
            data: null,
            error: err?.response?.data?.message || 'Không tải được chi tiết voucher',
          },
        }));
      });
    return () => {
      active = false;
    };
  }, [activeVoucherId, usageCacheKey, usageMap]);

  const handleAddClick = () => {
    setVoucherToEdit(null);
    setIsModalOpen(true);
  };

  const handleEditClick = (voucher) => {
    setVoucherToEdit(voucher);
    setIsModalOpen(true);
  };

  const handleToggleStatus = async (voucher) => {
    const isLocked = voucher.status === 'inactive';
    const nextStatus = isLocked ? 'active' : 'inactive';
    const actionText = isLocked ? 'mở khóa' : 'khóa';
    const ok = await confirm(`Bạn có chắc chắn muốn ${actionText} voucher "${voucher.code}"?`);
    if (!ok) return;
    try {
      await vouchersApi.setStatus(voucher.id, nextStatus);
      toast.success(`Đã ${actionText} mã giảm giá "${voucher.code}" thành công`);
      fetchVouchers();
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          `${actionText.charAt(0).toUpperCase() + actionText.slice(1)} voucher thất bại`,
      );
    }
  };

  const handleOpenExtendModal = (voucher) => {
    setVoucherToExtend(voucher);
    setExtendModalOpen(true);
  };

  const handleConfirmSoftDelete = async () => {
    if (!voucherToDelete) return;
    try {
      setDeleting(true);
      await vouchersApi.deleteVoucher(voucherToDelete.id);
      toast.success(`Đã xóa mềm mã giảm giá "${voucherToDelete.code}" thành công`);
      setVoucherToDelete(null);
      await fetchVouchers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa mềm mã giảm giá thất bại');
    } finally {
      setDeleting(false);
    }
  };

  const handleSave = async (savedData) => {
    if (voucherToEdit) {
      await vouchersApi.updateVoucher(voucherToEdit.id, savedData);
      toast.success(`Đã cập nhật mã giảm giá "${savedData.code || voucherToEdit.code}"`);
    } else {
      await vouchersApi.createVoucher(savedData);
      toast.success(`Đã tạo mã giảm giá "${savedData.code}" thành công`);
    }
    setIsModalOpen(false);
    await fetchVouchers();
  };

  const fullVoucher = usageEntry?.data?.voucher || selectedVoucher;
  const usages = usageEntry?.data?.usages || [];
  const summary = usageEntry?.data?.summary || {
    totalUsed: selectedVoucher?.usedQuantity || 0,
    totalDiscountGiven: 0,
  };
  const productDetails = (fullVoucher?.details || []).filter((d) => d.product);

  const selectedIsLocked = selectedVoucher?.status === 'inactive';
  const selectedIsDraft = selectedVoucher?.status === 'draft';
  const selectedIsExpired =
    selectedVoucher &&
    (selectedVoucher.status === 'expired' ||
      (selectedVoucher.endDate && new Date(selectedVoucher.endDate) < new Date()));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            Quản lý Mã giảm giá Sàn
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {totalItems} mã giảm giá • Nhấn trực tiếp từng mã bên trái để xem chi tiết &amp; lịch sử sử dụng bên phải
          </p>
        </div>
        <Button icon={Plus} onClick={handleAddClick}>
          Thêm Voucher
        </Button>
      </div>

      {/* Main - Sub Split Layout (60% Main / 40% Sub) */}
      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-5 items-start">
        {/* MAIN PANEL: Voucher List */}
        <div className="min-w-0 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg px-3 py-2">
              <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                placeholder="Tìm theo mã, tên hoặc loại sản phẩm..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent border-none outline-none text-sm w-full dark:text-slate-200"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-5 h-5 animate-spin text-[#1A3A2C] dark:text-[#C9A84C]" />
                <span className="ml-2 text-xs text-slate-500">Đang tải...</span>
              </div>
            ) : currentVouchers.length === 0 ? (
              <div className="text-center py-16 text-sm text-slate-500 dark:text-slate-400">
                Không tìm thấy voucher nào.
              </div>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                    <th className="px-3.5 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                      Mã &amp; Tên
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase text-right">
                      Giảm giá
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase text-right">
                      Trạng thái
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {currentVouchers.map((v) => {
                    const isLocked = v.status === 'inactive';
                    const isDraft = v.status === 'draft';
                    const isExpired =
                      v.status === 'expired' || (v.endDate && new Date(v.endDate) < new Date());
                    const isSelected = activeVoucherId === v.id;
                    return (
                      <tr
                        key={v.id}
                        onClick={() => setSelectedVoucherId(v.id)}
                        className={`transition-colors cursor-pointer border-l-[3px] ${
                          isSelected
                            ? 'bg-[#EEF5F1]/80 dark:bg-[#1A3A2C]/35 border-l-[#1A3A2C] dark:border-l-[#C9A84C]'
                            : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="px-3.5 py-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 px-2 py-0.5 rounded text-[#1A3A2C] dark:text-[#DEC47E] font-semibold border border-[#2A5C4A]/15 dark:border-[#C9A84C]/25">
                              {v.code}
                            </span>
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate max-w-[160px]">
                              {v.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                            <span>
                              Dùng: {v.usedQuantity || 0}/{v.quantity}
                            </span>
                            {v.campaign && (
                              <span className="text-amber-600 dark:text-amber-400 truncate max-w-[150px]">
                                • [{v.campaign.year}] {v.campaign.name}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                            {v.discountType === 'percentage'
                              ? `${v.discountValue}%`
                              : formatCurrency(v.discountValue)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <Badge
                            variant={
                              isLocked ? 'default' : isDraft ? 'warning' : isExpired ? 'error' : 'success'
                            }
                            className="text-[10px]"
                          >
                            {isLocked
                              ? 'ĐÃ KHÓA'
                              : isDraft
                                ? 'BẢN NHÁP'
                                : isExpired
                                  ? 'HẾT HẠN'
                                  : 'HOẠT ĐỘNG'}
                          </Badge>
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
            onPageChange={setPage}
            itemLabel="voucher"
          />
        </div>

        {/* SUB PANEL: Inline Voucher Detail & Usage History */}
        <div className="min-w-0 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] flex flex-col overflow-hidden">
          {!selectedVoucher ? (
            <div className="flex flex-col items-center justify-center py-24 text-slate-400 text-sm">
              <Ticket className="w-10 h-10 mb-2 opacity-30" />
              <span>Chọn một mã giảm giá ở danh sách bên trái để xem chi tiết</span>
            </div>
          ) : (
            <>
              {/* Sticky Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm font-bold bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 px-2.5 py-0.5 rounded-lg text-[#1A3A2C] dark:text-[#DEC47E] border border-[#2A5C4A]/20">
                      {fullVoucher.code}
                    </span>
                    <Badge
                      variant={
                        selectedIsLocked
                          ? 'default'
                          : selectedIsDraft
                            ? 'warning'
                            : selectedIsExpired
                              ? 'error'
                              : 'success'
                      }
                    >
                      {selectedIsLocked
                        ? 'ĐÃ KHÓA'
                        : selectedIsDraft
                          ? 'BẢN NHÁP'
                          : selectedIsExpired
                            ? 'HẾT HẠN'
                            : 'HOẠT ĐỘNG'}
                    </Badge>
                  </div>
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-1 truncate">
                    {fullVoucher.name}
                  </h2>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={CalendarPlus}
                    onClick={() => handleOpenExtendModal(selectedVoucher)}
                    title="Gia hạn thời hạn voucher"
                  >
                    Gia hạn
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={Edit}
                    onClick={() => handleEditClick(selectedVoucher)}
                    title="Chỉnh sửa voucher"
                  >
                    Sửa
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={selectedIsLocked ? Unlock : Lock}
                    className={
                      selectedIsLocked
                        ? 'text-emerald-600 hover:bg-emerald-50'
                        : 'text-amber-600 hover:bg-amber-50'
                    }
                    onClick={() => handleToggleStatus(selectedVoucher)}
                    title={selectedIsLocked ? 'Mở khóa voucher' : 'Khóa voucher'}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    className="text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    onClick={() => setVoucherToDelete(selectedVoucher)}
                    title="Xóa mềm mã giảm giá"
                  />
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {loadingUsage ? (
                  <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                    Đang tải chi tiết &amp; lịch sử sử dụng voucher...
                  </div>
                ) : usageEntry?.error ? (
                  <div className="p-4 rounded-lg bg-rose-50 text-rose-700 text-xs">
                    {usageEntry.error}
                  </div>
                ) : (
                  <>
                    {/* 3 Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Ticket className="w-3.5 h-3.5" /> Mức giảm &amp; Điều kiện
                        </div>
                        <div className="text-base font-bold text-[#1A3A2C] dark:text-[#DEC47E] mt-1">
                          {fullVoucher.discountType === 'percentage'
                            ? `${fullVoucher.discountValue}%`
                            : formatCurrency(fullVoucher.discountValue)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 space-y-0.5">
                          <div>
                            Đơn tối thiểu:{' '}
                            {fullVoucher.minOrderAmount
                              ? formatCurrency(fullVoucher.minOrderAmount)
                              : 'Không giới hạn'}
                          </div>
                          {fullVoucher.maxDiscountAmount && (
                            <div>Giảm tối đa: {formatCurrency(fullVoucher.maxDiscountAmount)}</div>
                          )}
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          <ReceiptText className="w-3.5 h-3.5" /> Lượt dùng &amp; Tổng giảm
                        </div>
                        <div className="text-base font-bold text-slate-800 dark:text-slate-100 mt-1">
                          {fullVoucher.usedQuantity || 0} / {fullVoucher.quantity} lượt
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 space-y-0.5">
                          <div>Mỗi khách: tối đa {fullVoucher.perUserLimit || 1} lượt</div>
                          <div>
                            Đã giảm:{' '}
                            <strong className="text-emerald-600">
                              {formatCurrency(summary.totalDiscountGiven)}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" /> Thời hạn &amp; CT KM
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200 mt-1">
                          {formatDate(fullVoucher.startDate)} → {formatDate(fullVoucher.endDate)}
                        </div>
                        {fullVoucher.campaign ? (
                          <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                            <Sparkles className="w-3 h-3 shrink-0" />
                            [{fullVoucher.campaign.year}] {fullVoucher.campaign.name}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400 mt-1">Voucher độc lập</div>
                        )}
                      </div>
                    </div>

                    {/* Applicable Scope / Products */}
                    <div>
                      <h4 className="text-xs font-semibold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5" />
                        Phạm vi áp dụng (
                        {fullVoucher.categories?.length > 0
                          ? `${fullVoucher.categories.length} loại sản phẩm`
                          : productDetails.length > 0
                            ? `${productDetails.length} sản phẩm`
                            : 'Toàn sàn'}
                        )
                      </h4>
                      {fullVoucher.categories?.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-800/30">
                          {fullVoucher.categories.map((c) => (
                            <span
                              key={c.id}
                              className="px-2.5 py-1 rounded-full text-xs bg-[#FBF7EC] text-[#B08A2E] dark:bg-[#C9A84C]/15 dark:text-[#DEC47E] font-medium"
                            >
                              {c.name}
                            </span>
                          ))}
                        </div>
                      ) : productDetails.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                          {productDetails.map((d) => (
                            <span
                              key={d.id || d.productId}
                              className="px-2.5 py-1 rounded-full text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                            >
                              {d.product?.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl">
                          Áp dụng cho tất cả sản phẩm trên sàn MIVA.
                        </p>
                      )}
                    </div>

                    {/* Usage History Table */}
                    <div>
                      <h4 className="text-xs font-semibold uppercase text-slate-500 mb-2">
                        Lịch sử áp dụng trên Hóa đơn ({usages.length})
                      </h4>
                      {usages.length === 0 ? (
                        <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl text-center">
                          Chưa có đơn hàng nào sử dụng mã giảm giá này.
                        </p>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl max-h-60">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase sticky top-0 text-[10px]">
                              <tr>
                                <th className="px-3 py-2">Mã đơn</th>
                                <th className="px-3 py-2">Khách hàng</th>
                                <th className="px-3 py-2 text-right">Đã giảm</th>
                                <th className="px-3 py-2 text-right">Tổng đơn</th>
                                <th className="px-3 py-2">Trạng thái</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {usages.map((u) => (
                                <tr key={u.id}>
                                  <td className="px-3 py-2 font-mono font-semibold text-blue-600">
                                    #{u.orderCode || u.orderId?.slice(0, 8)}
                                  </td>
                                  <td className="px-3 py-2">{u.customerName}</td>
                                  <td className="px-3 py-2 text-right font-semibold text-emerald-600 whitespace-nowrap">
                                    -{formatCurrency(u.discountAmount)}
                                  </td>
                                  <td className="px-3 py-2 text-right whitespace-nowrap">
                                    {formatCurrency(u.orderTotal)}
                                  </td>
                                  <td className="px-3 py-2">
                                    <Badge variant={u.reversedAt ? 'warning' : 'success'}>
                                      {u.reversedAt ? 'Đã hoàn lượt' : u.orderStatus || 'Đã áp dụng'}
                                    </Badge>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <VoucherFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        voucherToEdit={voucherToEdit}
        onSave={handleSave}
      />

      <ExtendEndDateModal
        isOpen={extendModalOpen && Boolean(voucherToExtend)}
        onClose={() => {
          setExtendModalOpen(false);
          setVoucherToExtend(null);
        }}
        title={
          voucherToExtend
            ? `Gia hạn thời hạn Voucher: ${voucherToExtend.code}`
            : 'Gia hạn thời gian áp dụng'
        }
        itemTitle={voucherToExtend?.name}
        itemCode={voucherToExtend?.code}
        currentEndDate={voucherToExtend?.endDate}
        onConfirm={async (isoEnd) => {
          if (!voucherToExtend) return;
          await vouchersApi.extendVoucher(voucherToExtend.id, isoEnd);
          toast.success(
            `Đã gia hạn voucher "${voucherToExtend.code}" đến ${formatDate(isoEnd)} thành công`,
          );
          await fetchVouchers();
        }}
      />

      {/* Modal xác nhận xóa mềm voucher */}
      <Modal
        isOpen={Boolean(voucherToDelete)}
        onClose={() => !deleting && setVoucherToDelete(null)}
        title="Xác nhận xóa mềm mã giảm giá"
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" disabled={deleting} onClick={() => setVoucherToDelete(null)}>
              Hủy
            </Button>
            <Button variant="danger" disabled={deleting} onClick={handleConfirmSoftDelete}>
              {deleting ? 'Đang xóa...' : 'Xác nhận xóa'}
            </Button>
          </>
        }
      >
        {voucherToDelete && (
          <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Bạn sắp xóa mềm mã giảm giá{' '}
                  <span className="font-mono font-bold">{voucherToDelete.code}</span>
                </p>
                <p className="text-xs mt-1 opacity-90">
                  Mã sẽ bị ẩn khỏi danh sách và khách hàng sẽ không thể thu thập hay sử dụng nữa. Lịch sử áp dụng trên các đơn hàng cũ vẫn được bảo toàn.
                </p>
              </div>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Tên chương trình:{' '}
              <strong className="text-slate-700 dark:text-slate-200">{voucherToDelete.name}</strong>
              {' · '}Đã sử dụng:{' '}
              <strong>
                {voucherToDelete.usedQuantity || 0}/{voucherToDelete.quantity}
              </strong>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
