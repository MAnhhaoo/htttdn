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
  Eye,
} from 'lucide-react';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import { ExtendEndDateModal } from '@shared/components/common/ExtendEndDateModal';
import { VoucherDetailModal } from '@shared/components/common/VoucherDetailModal';
import { voucherService } from '../../services/voucherService';
import { formatCurrency, formatDate } from '../../utils/formatHelpers';
import { Button, Input, Select, Badge, Modal, useToast, useConfirm } from '../../components/ui';
import VoucherFormModal from './VoucherFormModal';

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'active', label: 'Đang chạy' },
  { value: 'draft', label: 'Nháp' },
  { value: 'inactive', label: 'Đã khóa' },
  { value: 'expired', label: 'Hết hạn' },
];

function getVoucherEffectiveStatus(voucher) {
  if (voucher.status === 'inactive') return 'inactive';
  if (voucher.status === 'draft') return 'draft';
  if (
    voucher.status === 'expired' ||
    (voucher.endDate && new Date(voucher.endDate) < new Date())
  ) {
    return 'expired';
  }
  return 'active';
}

export default function VoucherManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState('all');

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
    const q = debouncedSearch.trim().toLowerCase();
    return vouchers.filter((v) => {
      const matchSearch =
        !q ||
        (v.code || '').toLowerCase().includes(q) ||
        (v.name || '').toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (statusFilter === 'all') return true;
      return getVoucherEffectiveStatus(v) === statusFilter;
    });
  }, [vouchers, debouncedSearch, statusFilter]);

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
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400" />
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
          className="bg-indigo-600 hover:bg-indigo-700 text-white self-start sm:self-auto"
          onClick={handleAddClick}
        >
          Tạo Voucher mới
        </Button>
      </div>

      <div className="bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 max-w-md relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
            <Input
              placeholder="Tìm theo mã hoặc tên chương trình voucher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              inputClassName="pl-9 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          <div className="w-full sm:w-52">
            <Select
              aria-label="Lọc theo trạng thái voucher"
              options={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                  Mã
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                  Tên Voucher
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                  Mức giảm
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                  Đã dùng / Giới hạn
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                  Thời hạn
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                  Trạng thái
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase text-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-sm text-slate-500">
                    Không tìm thấy voucher nào
                  </td>
                </tr>
              ) : (
                filtered.map((v) => {
                  const isLocked = v.status === 'inactive';
                  const isDraft = v.status === 'draft';
                  const isExpired =
                    v.status === 'expired' || (v.endDate && new Date(v.endDate) < new Date());
                  return (
                    <tr
                      key={v.id}
                      className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 rounded font-mono text-sm font-semibold">
                          {v.code}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-800 dark:text-slate-100">
                        {v.name}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-800 dark:text-slate-100">
                        {v.discountType === 'percentage'
                          ? `${v.discountValue}%`
                          : formatCurrency(v.discountValue)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400">
                        {v.usedQuantity || 0}/{v.quantity}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        <div>
                          {formatDate(v.startDate)} → {formatDate(v.endDate)}
                        </div>
                        {isExpired && (
                          <span className="text-[10px] text-rose-500 font-semibold">
                            (Đã hết hạn)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={isLocked ? 'default' : isDraft ? 'warning' : isExpired ? 'error' : 'success'}>
                          {isLocked ? 'ĐÃ KHÓA' : isDraft ? 'BẢN NHÁP' : isExpired ? 'HẾT HẠN' : 'HOẠT ĐỘNG'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Eye}
                            className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                            onClick={() => setVoucherToView(v)}
                            title="Xem chi tiết & lịch sử sử dụng"
                            aria-label="Xem chi tiết & lịch sử sử dụng"
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={CalendarPlus}
                            className={
                              isExpired
                                ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60'
                                : 'text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400'
                            }
                            onClick={() => handleOpenExtendModal(v)}
                            title={
                              isExpired
                                ? 'Voucher đã hết hạn - Bấm để gia hạn'
                                : 'Gia hạn thời hạn voucher'
                            }
                            aria-label={
                              isExpired
                                ? 'Gia hạn voucher đã hết hạn'
                                : 'Gia hạn thời hạn voucher'
                            }
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Edit}
                            className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                            onClick={() => handleEditClick(v)}
                            title="Chỉnh sửa voucher"
                            aria-label="Chỉnh sửa voucher"
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={isLocked ? Unlock : Lock}
                            className={
                              isLocked
                                ? 'text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400'
                                : 'text-slate-400 hover:text-amber-600 dark:hover:text-amber-400'
                            }
                            onClick={() => handleToggleStatus(v)}
                            title={isLocked ? 'Mở khóa voucher' : 'Khóa voucher'}
                            aria-label={isLocked ? 'Mở khóa voucher' : 'Khóa voucher'}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            onClick={() => setVoucherToDelete(v)}
                            title="Xóa mềm voucher gian hàng"
                            aria-label="Xóa mềm voucher gian hàng"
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
                • Voucher sẽ được <strong className="text-slate-800 dark:text-slate-100">ẩn khỏi danh sách hiển thị</strong> của gian hàng và không thể áp dụng cho các đơn hàng mới.
              </p>
              <p>
                • Toàn bộ dữ liệu cấu hình và <strong className="text-slate-800 dark:text-slate-100">lịch sử đơn hàng đã áp dụng mã trong cơ sở dữ liệu vẫn được giữ nguyên 100%</strong> để phục vụ đối soát doanh thu.
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
