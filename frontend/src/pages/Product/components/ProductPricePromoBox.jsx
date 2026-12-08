import { Ticket } from 'lucide-react';
import { formatPrice } from '../../../utils/formatPrice';
import { formatVoucherShortLabel } from '../../../utils/voucherPrice';
import { VoucherTicketCheckIcon } from '../../../components/product/VoucherBadges';

export default function ProductPricePromoBox({
  deal,
  quantity,
  rawLineTotal,
  tier1PromoDiscount,
}) {
  if (deal.hasDiscount) {
    const strikethroughPrice = tier1PromoDiscount > 0 ? rawLineTotal : deal.originalTotal;
    const totalSaved = Math.max(0, Math.round((strikethroughPrice - deal.totalAmount) * 100) / 100);
    const totalDiscountPercent =
      strikethroughPrice > 0 && totalSaved > 0
        ? Math.min(99, Math.max(1, Math.round((totalSaved / strikethroughPrice) * 100)))
        : deal.discountPercent;

    return (
      <section
        aria-label="Giá sau giảm"
        className="mb-6 rounded-xl overflow-hidden border border-[#2A5C4A]/30 dark:border-[#C9A84C]/30 shadow-xs"
      >
        <div className="bg-gradient-to-r from-[#1A3A2C] via-[#234B3A] to-[#2A5C4A] text-[#F5ECD7] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <Ticket className="w-4 h-4 text-[#C9A84C] shrink-0" />
            <span>
              {deal.vendorOffer && deal.platformOffer
                ? 'Ưu đãi gộp Voucher Shop + Toàn Sàn'
                : 'Giá ưu đãi dành riêng cho bạn'}
            </span>
          </span>
          <span className="bg-[#C9A84C]/20 text-[#F5ECD7] border border-[#C9A84C]/35 px-2 py-0.5 rounded text-xs font-bold">
            Tiết kiệm {formatPrice(totalSaved)} (-{totalDiscountPercent}%)
          </span>
        </div>

        <div className="bg-[#EEF5F1]/80 dark:bg-[#13221B] px-4 sm:px-5 py-4 space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-3xl sm:text-4xl font-extrabold text-[#1A3A2C] dark:text-[#DEC47E] tracking-tight">
              {formatPrice(deal.totalAmount)}
            </span>
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#2A5C4A] dark:text-[#C9A84C]">
              <VoucherTicketCheckIcon className="w-4 h-4" />
              <span>Giá Sau Voucher</span>
            </span>
            <span className="text-sm sm:text-base text-light-muted dark:text-dark-muted line-through">
              {formatPrice(strikethroughPrice)}
            </span>
          </div>

          <p className="text-xs text-light-muted dark:text-dark-muted">
            {tier1PromoDiscount > 0 && (
              <>
                Đã áp KM sản phẩm{' '}
                <strong className="text-[#1A3A2C] dark:text-[#DEC47E]">
                  (-{formatPrice(tier1PromoDiscount)})
                </strong>
                {' · '}
              </>
            )}
            {deal.vendorOffer && deal.platformOffer ? (
              <>
                Đã tính gộp mã Shop{' '}
                <strong className="text-[#1A3A2C] dark:text-[#DEC47E]">
                  {deal.vendorOffer.code}
                </strong>{' '}
                (-{formatPrice(deal.vendorDiscount)}) + mã Sàn{' '}
                <strong className="text-[#1A3A2C] dark:text-[#DEC47E]">
                  {deal.platformOffer.code}
                </strong>{' '}
                (-{formatPrice(deal.platformDiscount)})
                {quantity > 1 ? ` cho ${quantity} sản phẩm` : ''}.
              </>
            ) : (
              <>
                Áp dụng mã{' '}
                <strong className="text-[#1A3A2C] dark:text-[#DEC47E]">
                  {(deal.vendorOffer || deal.platformOffer)?.code}
                </strong>{' '}
                (-{formatPrice(deal.discountAmount)})
                {quantity > 1 ? ` cho ${quantity} sản phẩm` : ''}. Tự động áp mã khi bấm Mua Với Voucher.
              </>
            )}
          </p>
        </div>
      </section>
    );
  }

  return (
    <div className="mb-6 rounded-xl bg-light-surface/80 dark:bg-dark-surface px-4 sm:px-5 py-4 border border-light-border/60 dark:border-dark-border/60 space-y-1.5">
      <div className="flex flex-wrap items-baseline gap-3">
        <div className="text-3xl sm:text-4xl font-extrabold text-[#1A3A2C] dark:text-[#DEC47E]">
          {formatPrice(deal.originalTotal || Math.max(0, rawLineTotal - tier1PromoDiscount))}
        </div>
        {tier1PromoDiscount > 0 && (
          <>
            <span className="text-sm sm:text-base text-light-muted dark:text-dark-muted line-through">
              {formatPrice(rawLineTotal)}
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-xs font-bold">
              Tiết kiệm {formatPrice(tier1PromoDiscount)} (KM SP)
            </span>
          </>
        )}
      </div>
      {deal.nextUnlockOffer && (
        <p className="text-xs sm:text-sm text-[#2A5C4A] dark:text-[#8BBAA1] font-medium">
          Mua thêm <strong>{formatPrice(deal.nextUnlockOffer.shortfall)}</strong> để mở khóa mã{' '}
          <strong>{deal.nextUnlockOffer.code}</strong> (
          {formatVoucherShortLabel(deal.nextUnlockOffer)} — tiết kiệm tới{' '}
          {formatPrice(deal.nextUnlockOffer.potentialDiscount)})
        </p>
      )}
    </div>
  );
}
