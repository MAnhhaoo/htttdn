import { Link } from 'react-router-dom';
import {
  Ticket,
  CheckCircle2,
  Copy,
  Check,
  Store,
  Calendar,
  Tag,
  ShoppingBag,
  Layers,
  X,
} from 'lucide-react';
import { formatPrice } from '../../../utils/formatPrice';

export default function VoucherDetailPanel({
  voucher,
  isCollected,
  copiedCode,
  formatDate,
  renderDiscountLabel,
  onClose,
  onCopyCode,
  onCollect,
}) {
  if (!voucher) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-light-muted dark:text-dark-muted space-y-2">
        <Ticket className="w-10 h-10 text-light-muted/30" />
        <p className="text-xs font-medium">
          Chọn một voucher ở khung bên trái để xem chi tiết ưu đãi và điều kiện áp dụng.
        </p>
      </div>
    );
  }

  const remaining = Math.max(0, Number(voucher.quantity || 0) - Number(voucher.usedQuantity || 0));
  const shopName = voucher.vendor?.storeName || voucher.vendor?.fullName;
  const products = (voucher.details || []).map((d) => d.product).filter(Boolean);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
            Chi tiết Voucher
          </span>
          <h2 className="text-base font-bold text-light-text dark:text-dark-text mt-0.5">
            {voucher.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-light-muted hover:text-light-text"
          title="Đóng chi tiết"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Code & Discount Banner */}
      <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-sm font-extrabold text-primary tracking-wider">
            {voucher.code}
          </span>
          <button
            type="button"
            onClick={() => onCopyCode(voucher.code)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-dark-card border border-primary/30 text-[11px] font-semibold text-primary hover:bg-primary hover:text-white transition"
          >
            {copiedCode === voucher.code ? (
              <>
                <Check className="w-3 h-3" /> Đã chép
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" /> Sao chép
              </>
            )}
          </button>
        </div>
        <p className="text-xl font-extrabold text-light-text dark:text-dark-text">
          {renderDiscountLabel(voucher)}
        </p>
        {voucher.maxDiscountAmount && (
          <p className="text-xs text-light-muted dark:text-dark-muted">
            Giảm tối đa: <strong>{formatPrice(voucher.maxDiscountAmount)}</strong>
          </p>
        )}
      </div>

      {/* Metadata */}
      <div className="space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="text-light-muted dark:text-dark-muted flex items-center gap-1.5 shrink-0">
            <Tag className="w-3.5 h-3.5 shrink-0" /> Đơn tối thiểu
          </span>
          <span className="font-semibold text-light-text dark:text-dark-text text-right">
            {voucher.minOrderAmount ? formatPrice(voucher.minOrderAmount) : 'Không yêu cầu'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-light-muted dark:text-dark-muted flex items-center gap-1.5 shrink-0">
            <Calendar className="w-3.5 h-3.5 shrink-0" /> Thời gian áp dụng
          </span>
          <span className="font-semibold text-light-text dark:text-dark-text text-right">
            {formatDate(voucher.startDate)} → {formatDate(voucher.endDate)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-light-muted dark:text-dark-muted flex items-center gap-1.5 shrink-0">
            <Layers className="w-3.5 h-3.5 shrink-0" /> Số lượng còn lại
          </span>
          <span className="font-semibold text-light-text dark:text-dark-text text-right">
            {remaining} / {voucher.quantity} (Tối đa {voucher.perUserLimit || 1} lần/khách)
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-light-muted dark:text-dark-muted flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5" /> Phạm vi áp dụng
          </span>
          <span className="font-semibold text-light-text dark:text-dark-text">
            {voucher.scope === 'platform' ? 'Toàn sàn MIVA' : shopName || 'Gian hàng đối tác'}
          </span>
        </div>
      </div>

      {/* Applicable Products */}
      {products.length > 0 && (
        <div className="pt-3 border-t border-light-border dark:border-dark-border space-y-2">
          <p className="text-xs font-bold text-light-text dark:text-dark-text">
            Sản phẩm áp dụng ({products.length}):
          </p>
          <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
            {products.map((prod) => (
              <Link
                key={prod.id}
                to={`/products/${prod.id}`}
                className="block px-3 py-2 rounded-xl bg-light-surface/70 dark:bg-dark-surface hover:bg-primary/10 text-xs font-medium text-light-text dark:text-dark-text hover:text-primary transition truncate"
              >
                {prod.name}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Primary CTA */}
      <div className="pt-3 border-t border-light-border dark:border-dark-border flex flex-col gap-2">
        {isCollected ? (
          <>
            <div className="w-full py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Bạn đã thu thập voucher này
            </div>
            <Link
              to="/cart"
              className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs"
            >
              <ShoppingBag className="w-4 h-4" />
              Áp dụng ngay tại Giỏ hàng
            </Link>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onCollect(null, voucher)}
            className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs"
          >
            <Ticket className="w-4 h-4" />
            Thu thập Voucher ngay
          </button>
        )}
      </div>
    </div>
  );
}
