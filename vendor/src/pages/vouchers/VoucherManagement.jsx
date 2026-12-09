import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  Edit,
  Plus,
  Loader2,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { ExtendEndDateModal } from '@shared/components/common/ExtendEndDateModal';
import { VoucherDetailModal } from '@shared/components/common/VoucherDetailModal';
import { voucherService } from '../../services/voucherService';
import { formatCurrency, formatDate } from '../../utils/formatHelpers';
import { Button, Input, Badge, Modal, useToast, useConfirm } from '../../components/ui';
import VoucherFormModal from './VoucherFormModal';
import VoucherSubPanel, { getVoucherStatusMeta } from './VoucherSubPanel';

const VOUCHER_STATUS_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'active', label: 'Hoạt động' },
  { key: 'draft', label: 'Bản nháp' },
  { key: 'inactive', label: 'Đã khóa' },
  { key: 'expired', label: 'Hết hạn' },
];

export default function VoucherManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Main–Sub selection + live detail state
  const [activeId, setActiveId] = useState(null);
  const [usageState, setUsageState] = useState({ key: '', data: null });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [voucherToEdit, setVoucherToEdit] = useState(null);

  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [voucherToExtend, setVoucherToExtend] = useState(null);

  const [voucherToDelete, setVoucherToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [voucherToView, setVoucherToView] = useState(null);

  const fetchVouchers = useCallback(async () => {
    try {
      setLoading(true);
      const data = await voucherService.getVendorVouchers();
      setVouchers(Array.isArray(data) ? data : data?.list || []);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Không tải được danh sách voucher.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    let active = true;
    voucherService
      .getVendorVouchers()
      .then((data) => {
        if (active) setVouchers(Array.isArray(data) ? data : data?.list || []);
      })
      .catch((error) => {
        if (active) {
          toast.error(error.response?.data?.message || 'Không tải được danh sách voucher.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vouchers.filter((v) => {
      const matchText =
        !q ||
        (v.code || '').toLowerCase().includes(q) ||
        (v.name || '').toLowerCase().includes(q);
      if (!matchText) return false;
      if (statusFilter === 'all') return true;
      return getVoucherStatusMeta(v).key === statusFilter;
    });
  }, [vouchers, search, statusFilter]);

  const activeVoucher = useMemo(
    () => filtered.find((v) => v.id === activeId) || filtered[0] || null,
    [filtered, activeId],
  );
  const activeVoucherId = activeVoucher?.id;
  const usageKey = activeVoucher
    ? `${activeVoucher.id}|${activeVoucher.status}|${activeVoucher.usedQuantity || 0}|${activeVoucher.endDate || ''}|${activeVoucher.updatedAt || ''}`
    : '';
  const loadingDetail = Boolean(usageKey) && usageState.key !== usageKey;
  const activeDetailData = usageState.key === usageKey ? usageState.data : null;

  useEffect(() => {
    if (!usageKey || !activeVoucherId) return undefined;
    let active = true;
    voucherService
      .getVoucherUsage(activeVoucherId)
      .then((res) => {
        if (!active) return;
        setUsageState({ key: usageKey, data: res?.data ?? res });
      })
      .catch(() => {
        if (active) setUsageState({ key: usageKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [usageKey, activeVoucherId]);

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
      await voucherService.updateVoucherStatus(voucher.id, nextStatus);
      toast.success(`Đã ${actionText} voucher "${voucher.code}".`);
      fetchVouchers();
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          `${actionText.charAt(0).toUpperCase() + actionText.slice(1)} voucher thất bại.`,
      );
    }
  };

  const handleOpenExtendModal = (voucher) => {
    setVoucherToExtend(voucher);
    setExtendModalOpen(true);
  };

  const handleConfirmExtend = async (isoEnd) => {
    if (!voucherToExtend) return;
    await voucherService.extendVoucher(voucherToExtend.id, isoEnd);
    await fetchVouchers();
    toast.success(
      `Đã gia hạn voucher "${voucherToExtend.code}" đến ${formatDate(isoEnd)}!`,
    );
  };

  const handleSave = async () => {
    setIsModalOpen(false);
    toast.success(
      voucherToEdit ? 'Đã cập nhật voucher gian hàng!' : 'Đã tạo voucher gian hàng mới!',
    );
    await fetchVouchers();
  };

  const handleConfirmDelete = async () => {
    if (!voucherToDelete || isDeleting) return;
    const target = voucherToDelete;
    try {
      setIsDeleting(true);
      await voucherService.deleteVoucher(target.id);
      toast.success(`Đã xóa mềm voucher "${target.code}" khỏi danh sách hiển thị.`);
      setVoucherToDelete(null);
      await fetchVouchers();
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Xóa mềm voucher thất bại. Vui lòng thử lại.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#1A3A2C] dark:text-[#DEC47E]" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            Mã giảm giá Shop
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Quản lý chương trình khuyến mãi và mã giảm giá áp dụng riêng cho sản phẩm của gian hàng
          </p>
        </div>
        <Button
          icon={Plus}
          className="bg-[#1A3A2C] hover:bg-[#2A5C4A] text-white self-start sm:self-auto"
          onClick={handleAddClick}
        >
          Tạo Voucher mới
        </Button>
      </div>

      {/* Main-Sub Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[13fr_8fr] gap-5 items-start">
        {/* MAIN: Danh sách mã giảm giá (cột rộng) */}
        <div className="bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                {VOUCHER_STATUS_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                      statusFilter === tab.key
                        ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                {filtered.length} voucher
              </span>
            </div>

            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Tìm theo mã hoặc tên chương trình voucher..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 focus:ring-[#2A5C4A] focus:border-[#2A5C4A]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="px-3.5 py-2.5">Mã</th>
                  <th className="px-3 py-2.5">Tên Voucher</th>
                  <th className="px-3 py-2.5">Mức giảm</th>
                  <th className="px-3 py-2.5">Lượt / Trạng thái</th>
                  <th className="px-3.5 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-10 text-sm text-slate-500">
                      Không tìm thấy voucher nào
                    </td>
                  </tr>
                ) : (
                  filtered.map((v) => {
                    const isSelected = activeVoucher?.id === v.id;
                    const meta = getVoucherStatusMeta(v);
                    return (
                      <tr
                        key={v.id}
                        onClick={() => setActiveId(v.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#1A3A2C]/6 dark:bg-[#2A5C4A]/20'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-3.5 py-3 align-top">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isSelected ? 'bg-[#1A3A2C] dark:bg-[#DEC47E]' : 'bg-transparent'
                              }`}
                            />
                            <span className="px-2 py-0.5 bg-[#EEF5F1] text-[#1A3A2C] dark:bg-[#1A3A2C]/50 dark:text-[#DEC47E] rounded font-mono text-xs font-bold whitespace-nowrap">
                              {v.code}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="font-medium text-slate-800 dark:text-slate-100 line-clamp-1 max-w-[200px]">
                            {v.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 whitespace-nowrap">
                            {formatDate(v.endDate)}
                            {meta.isExpired && (
                              <span className="ml-1 text-rose-500 font-semibold">(Hết hạn)</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          {v.discountType === 'percentage'
                            ? `${v.discountValue}%`
                            : formatCurrency(v.discountValue)}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="flex flex-col items-start gap-1">
                            <Badge variant={meta.variant}>{meta.label}</Badge>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              {v.usedQuantity || 0}/{v.quantity} lượt
                            </span>
                          </div>
                        </td>
                        <td
                          className="px-3.5 py-3 align-top text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={Edit}
                              className="text-slate-400 hover:text-[#1A3A2C] dark:hover:text-[#DEC47E]"
                              onClick={() => handleEditClick(v)}
                              title="Chỉnh sửa voucher"
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={Trash2}
                              className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              onClick={() => setVoucherToDelete(v)}
                              title="Xóa mềm voucher gian hàng"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* SUB: Chi tiết voucher đang chọn & thao tác */}
        <VoucherSubPanel
          voucher={activeVoucher}
          detailData={activeDetailData}
          loadingDetail={loadingDetail}
          onViewModal={setVoucherToView}
          onExtend={handleOpenExtendModal}
          onEdit={handleEditClick}
          onToggleStatus={handleToggleStatus}
          onDelete={setVoucherToDelete}
        />
      </div>

      <VoucherDetailModal
        isOpen={Boolean(voucherToView)}
        onClose={() => setVoucherToView(null)}
        voucher={voucherToView}
        fetchUsageFn={voucherService.getVoucherUsage}
      />

      <VoucherFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        voucherToEdit={voucherToEdit}
        onSave={handleSave}
      />

      <ExtendEndDateModal
        isOpen={extendModalOpen && Boolean(voucherToExtend)}
        onClose={() => setExtendModalOpen(false)}
        title={`Gia hạn thời hạn Voucher: ${voucherToExtend?.code || ''}`}
        itemTitle={voucherToExtend?.name}
        itemCode={voucherToExtend?.code}
        currentEndDate={voucherToExtend?.endDate}
        onConfirm={handleConfirmExtend}
      />

      <Modal
        isOpen={Boolean(voucherToDelete)}
        onClose={() => {
          if (!isDeleting) setVoucherToDelete(null);
        }}
        title="Xóa mềm Voucher gian hàng"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={isDeleting}
              onClick={() => setVoucherToDelete(null)}
            >
              Hủy bỏ
            </Button>
            <Button
              variant="danger"
              icon={isDeleting ? Loader2 : Trash2}
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className={isDeleting ? '[&_svg]:animate-spin' : ''}
            >
              {isDeleting ? 'Đang xử lý...' : 'Xác nhận xóa mềm'}
            </Button>
          </>
        }
      >
        {voucherToDelete && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                Bạn có chắc chắn muốn xóa mềm voucher{' '}
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {voucherToDelete.code}
                </span>
                {voucherToDelete.name ? ` (${voucherToDelete.name})` : ''}?
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
              <p>
                • Voucher sẽ được{' '}
                <strong className="text-slate-800 dark:text-slate-100">
                  ẩn khỏi danh sách hiển thị
                </strong>{' '}
                của gian hàng và không thể áp dụng cho các đơn hàng mới.
              </p>
              <p>
                • Toàn bộ dữ liệu cấu hình và{' '}
                <strong className="text-slate-800 dark:text-slate-100">
                  lịch sử đơn hàng đã áp dụng mã trong cơ sở dữ liệu vẫn được giữ nguyên 100%
                </strong>{' '}
                để phục vụ đối soát doanh thu.
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
