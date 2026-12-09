import {
  Ticket,
  Package,
  ReceiptText,
  Calendar,
  Sparkles,
  ArrowUpRight,
  CalendarPlus,
  Edit,
  Lock,
  Unlock,
  Trash2,
  Loader2,
} from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/formatHelpers';
import { Badge, Button } from '../../components/ui';

export function getVoucherStatusMeta(voucher) {
  const isLocked = voucher?.status === 'inactive';
  const isDraft = voucher?.status === 'draft';
  const isExpired =
    voucher?.status === 'expired' ||
    (voucher?.endDate && new Date(voucher.endDate) < new Date());

  if (isLocked) return { key: 'inactive', label: 'ĐÃ KHÓA', variant: 'default', isLocked, isDraft, isExpired };
  if (isDraft) return { key: 'draft', label: 'BẢN NHÁP', variant: 'warning', isLocked, isDraft, isExpired };
  if (isExpired) return { key: 'expired', label: 'HẾT HẠN', variant: 'error', isLocked, isDraft, isExpired };
  return { key: 'active', label: 'HOẠT ĐỘNG', variant: 'success', isLocked, isDraft, isExpired };
}

// Panel Sub: hiển thị chi tiết mã giảm giá đang chọn, sản phẩm áp dụng, lịch sử dùng & nút thao tác
export default function VoucherSubPanel({
  voucher,
  detailData,
  loadingDetail,
  onViewModal,
  onExtend,
  onEdit,
  onToggleStatus,
  onDelete,
}) {
  if (!voucher) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-10 text-center text-xs text-slate-400">
        <Ticket className="w-9 h-9 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
        Chọn một mã giảm giá bên trái để xem chi tiết cấu hình và lịch sử sử dụng.
      </div>
    );
  }

  const fullVoucher = detailData?.voucher || voucher;
  const usages = detailData?.usages || [];
  const summary = detailData?.summary || {
    totalUsed: fullVoucher.usedQuantity || 0,
    totalDiscountGiven: 0,
  };
  const productDetails = (fullVoucher.details || []).filter((d) => d.product);
  const meta = getVoucherStatusMeta(fullVoucher);
  const usedQty = Number(fullVoucher.usedQuantity || 0);
  const maxQty = Math.max(1, Number(fullVoucher.quantity || 1));
  const usedPct = Math.min(100, Math.round((usedQty / maxQty) * 100));

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          <span className="px-2 py-0.5 rounded-md bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 text-[#1A3A2C] dark:text-[#DEC47E] font-mono font-bold text-sm truncate">
            {fullVoucher.code}
          </span>
          <Badge variant={meta.variant}>{meta.label}</Badge>
        </div>
        <button
          type="button"
          onClick={() => onViewModal(voucher)}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          title="Xem chi tiết & lịch sử sử dụng đầy đủ"
        >
          Chi tiết
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 space-y-3.5 text-xs">
        {/* Title & Campaign */}
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
            {fullVoucher.name || 'Chương trình mã giảm giá'}
          </h3>
          {fullVoucher.campaign ? (
            <span className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60">
              <Sparkles className="w-3 h-3" />
              [{fullVoucher.campaign.year}] {fullVoucher.campaign.name}
            </span>
          ) : (
            <p className="text-[11px] text-slate-400 mt-0.5">Mã giảm giá độc lập của gian hàng</p>
          )}
        </div>

        {/* 2 Metric Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Ticket className="w-3 h-3" /> Mức giảm
            </p>
            <p className="text-base font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
              {fullVoucher.discountType === 'percentage'
                ? `${fullVoucher.discountValue}%`
                : formatCurrency(fullVoucher.discountValue)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Đơn tối thiểu:{' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {fullVoucher.minOrderAmount ? formatCurrency(fullVoucher.minOrderAmount) : '0 ₫'}
              </span>
            </p>
            {fullVoucher.maxDiscountAmount && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tối đa:{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {formatCurrency(fullVoucher.maxDiscountAmount)}
                </span>
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <ReceiptText className="w-3 h-3" /> Lượt sử dụng
            </p>
            <p className="text-base font-bold text-slate-900 dark:text-white">
              {usedQty} <span className="text-xs font-normal text-slate-400">/ {fullVoucher.quantity}</span>
            </p>
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1A3A2C] dark:bg-[#C9A84C] transition-all"
                style={{ width: `${usedPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tổng giảm:{' '}
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(summary.totalDiscountGiven || 0)}
              </span>
            </p>
          </div>
        </div>

        {/* Validity period */}
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Thời hạn áp dụng
            </p>
            <span className="text-[11px] text-slate-400">
              Mỗi khách: tối đa {fullVoucher.perUserLimit || 1} lượt
            </span>
          </div>
          <p className="font-medium text-slate-700 dark:text-slate-200">
            {formatDate(fullVoucher.startDate)} → {formatDate(fullVoucher.endDate)}
          </p>
          {meta.isExpired && (
            <p className="text-[11px] font-semibold text-rose-500">
              Mã đã hết hạn — có thể bấm Gia hạn để tiếp tục sử dụng.
            </p>
          )}
        </div>

        {/* Applicable Products */}
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Package className="w-3 h-3" /> Sản phẩm áp dụng ({productDetails.length})
          </p>
          {loadingDetail && productDetails.length === 0 ? (
            <div className="flex items-center gap-1.5 text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải chi tiết...
            </div>
          ) : productDetails.length === 0 ? (
            <p className="text-slate-400">Áp dụng theo cấu hình gian hàng.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
              {productDetails.map((d) => (
                <span
                  key={d.id || d.product?.id}
                  className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-medium border border-slate-200/70 dark:border-slate-700"
                >
                  {d.product?.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Recent Usages */}
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Lượt áp dụng gần đây ({usages.length})
          </p>
          {loadingDetail && !detailData ? (
            <div className="flex items-center gap-1.5 text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải lịch sử sử dụng...
            </div>
          ) : usages.length === 0 ? (
            <p className="text-slate-400">Chưa có đơn hàng nào áp dụng mã này.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-100 dark:border-slate-800 max-h-36 overflow-y-auto">
              {usages.slice(0, 5).map((u) => (
                <li key={u.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-slate-700 dark:text-slate-200 truncate">
                      #{u.order?.orderCode || u.orderId?.slice(0, 8)}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {formatDate(u.createdAt || u.order?.createdAt)}
                    </p>
                  </div>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                    -{formatCurrency(u.discountAmount || 0)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          icon={Edit}
          className="bg-[#1A3A2C] hover:bg-[#2A5C4A] text-white"
          onClick={() => onEdit(voucher)}
        >
          Chỉnh sửa
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon={CalendarPlus}
          className={meta.isExpired ? 'border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300' : ''}
          onClick={() => onExtend(voucher)}
        >
          Gia hạn
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon={meta.isLocked ? Unlock : Lock}
          onClick={() => onToggleStatus(voucher)}
        >
          {meta.isLocked ? 'Mở khóa' : 'Khóa mã'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={Trash2}
          className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 ml-auto"
          onClick={() => onDelete(voucher)}
        >
          Xóa mềm
        </Button>
      </div>
    </div>
  );
}
