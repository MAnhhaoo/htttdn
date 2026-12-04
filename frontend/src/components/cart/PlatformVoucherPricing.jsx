import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Ticket, Tag } from 'lucide-react';
import { useVoucherOffers } from '../../hooks/useVoucherOffers';
import { voucherService } from '../../services/voucherService';
import { formatPrice } from '../../utils/formatPrice';

/**
 * Phần nhập và chọn mã giảm giá TOÀN SÀN do Admin tạo.
 */
export function PlatformVoucherPricing({ items, pricing, offers: externalOffers }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const fallbackOffers = useVoucherOffers(
    externalOffers ? [] : items.map((item) => item.productVariant?.productColor?.product?.id),
  );
  const offers = Array.isArray(externalOffers)
    ? externalOffers
    : Array.isArray(fallbackOffers)
      ? fallbackOffers
      : [];
  const userId = useSelector((state) => state.auth.user?.id || state.auth.user?.userID || 'guest');
  const collectedIds = voucherService.getCollectedIds(userId);
  const platformOffers = offers
    .filter((offer) => offer.scope === 'platform')
    .sort((a, b) => Number(collectedIds.includes(b.id)) - Number(collectedIds.includes(a.id)));
  const appliedCode = pricing.platformCode;

  const targetItem = items.find(
    (i) =>
      (i.productVariant?.productColor?.product?.vendorId || 'platform') ===
      pricing.targetPlatformVendorId,
  );
  const targetStoreName =
    targetItem?.productVariant?.productColor?.product?.vendor?.storeName || 'Cửa hàng MIVA';
  const hasMultipleVendors =
    new Set(items.map((i) => i.productVariant?.productColor?.product?.vendorId || 'platform'))
      .size > 1;

  const handleApply = () => {
    const raw = draft.trim().toUpperCase();
    if (!raw) {
      pricing.removePlatformCode();
      setError('');
      return;
    }

    const isVendorVoucher = offers.some((o) => o.code === raw && o.scope === 'vendor');
    if (isVendorVoucher) {
      setError(
        `Mã "${raw}" là mã giảm giá của shop. Vui lòng nhập ở khung kiện hàng của shop bên trên.`,
      );
      return;
    }

    setError('');
    pricing.setPlatformCode(raw);
    setDraft('');
  };

  const handleRemove = () => {
    pricing.removePlatformCode();
    setError('');
    setDraft('');
  };

  let platformDiscount = 0;
  if (pricing.data?.packages) {
    for (const pack of pricing.data.packages) {
      const pDiscount =
        pack.applications
          ?.filter((a) => a.scope === 'platform')
          ?.reduce((sum, a) => sum + Number(a.discountAmount), 0) || 0;
      platformDiscount += pDiscount;
    }
  }

  return (
    <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-bold text-light-text dark:text-dark-text">
          <Ticket className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>Mã giảm giá toàn sàn</span>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 px-1.5 py-0.5 rounded">
          Toàn sàn
        </span>
      </div>

      {appliedCode ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-dark-card border border-amber-300 dark:border-amber-700">
            <div>
              <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-amber-600" />
                Đang dùng mã sàn: <strong className="underline ml-0.5">{appliedCode}</strong>
              </span>
              {hasMultipleVendors && targetStoreName && (
                <p className="text-[11px] text-light-muted dark:text-dark-muted mt-0.5">
                  (Áp dụng vào kiện:{' '}
                  <span className="font-semibold text-light-text dark:text-dark-text">
                    {targetStoreName}
                  </span>
                  )
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleRemove}
              className="text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer ml-2 hover:underline"
            >
              Bỏ mã
            </button>
          </div>
          {platformDiscount > 0 && (
            <div className="flex justify-between text-xs text-amber-700 dark:text-amber-300 px-1">
              <span>Sàn giảm:</span>
              <strong className="font-bold">-{formatPrice(platformDiscount)}</strong>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              id="platform-voucher-input"
              aria-label="Mã giảm giá toàn sàn"
              placeholder="Nhập mã giảm giá toàn sàn..."
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value.toUpperCase());
                setError('');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleApply();
                }
              }}
              className="min-w-0 flex-1 rounded-lg border border-light-border dark:border-dark-border px-2.5 py-1.5 text-xs bg-white dark:bg-dark-card text-light-text dark:text-dark-text focus:ring-1 focus:ring-amber-500 focus:border-amber-500 outline-none"
            />
            <button
              type="button"
              disabled={pricing.loading}
              onClick={handleApply}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs rounded-lg transition cursor-pointer shadow-xs disabled:opacity-50"
            >
              {pricing.loading ? '...' : 'Áp dụng'}
            </button>
          </div>
          <p className="text-[11px] text-light-muted dark:text-dark-muted">
            Áp dụng mã ưu đãi toàn sàn do MIVA phát hành.
          </p>
        </div>
      )}

      {error && (
        <p className="text-xs text-rose-500 font-medium" role="alert">
          {error}
        </p>
      )}

      {platformOffers.length > 0 && (
        <div className="space-y-1 pt-1 border-t border-amber-200/60 dark:border-amber-800/40">
          <span className="text-[11px] font-medium text-light-muted dark:text-dark-muted block">
            Mã sàn có sẵn:
          </span>
          <div className="flex flex-wrap gap-1">
            {platformOffers.map((offer) => {
              const isSelected = appliedCode === offer.code;
              return (
                <button
                  key={offer.id}
                  type="button"
                  aria-label={`Dùng mã ${offer.code}`}
                  className={`rounded border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition ${
                    isSelected
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-300 bg-white/80 dark:bg-dark-card hover:bg-amber-100 dark:hover:bg-amber-900/40'
                  }`}
                  title={`${offer.name}${
                    offer.minOrderAmount ? ` · Đơn từ ${formatPrice(offer.minOrderAmount)}` : ''
                  }${
                    offer.maxDiscountAmount
                      ? ` · Giảm tối đa ${formatPrice(offer.maxDiscountAmount)}`
                      : ''
                  }`}
                  onClick={() => {
                    pricing.setPlatformCode(offer.code);
                    setError('');
                    setDraft('');
                  }}
                >
                  Dùng mã {offer.code}
                  {collectedIds.includes(offer.id) ? ' ★' : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
