import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Store, Ticket, Tag } from 'lucide-react';
import { useVoucherOffers } from '../../hooks/useVoucherOffers';
import { voucherService } from '../../services/voucherService';
import { formatPrice } from '../../utils/formatPrice';

export { PlatformVoucherPricing } from './PlatformVoucherPricing';

/**
 * Ô nhập & chọn mã giảm giá của 1 Vendor cụ thể (dùng trong từng thẻ kiện hàng thống nhất).
 */
export function VendorVoucherSelector({
  vendorId,
  storeName,
  groupItems = [],
  pricing,
  offers: externalOffers,
  compact = false,
}) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const fallbackOffers = useVoucherOffers(
    externalOffers
      ? []
      : groupItems.map((item) => item.productVariant?.productColor?.product?.id),
  );
  const offers = Array.isArray(externalOffers)
    ? externalOffers
    : Array.isArray(fallbackOffers)
      ? fallbackOffers
      : [];

  const vendorCodes =
    pricing.vendorCodesMap?.[vendorId] ||
    pricing.selections
      ?.find((selection) => selection.vendorId === vendorId)
      ?.codes?.filter((c) => c !== pricing.platformCode) ||
    [];

  const userId = useSelector((state) => state.auth.user?.id || state.auth.user?.userID || 'guest');
  const collectedIds = voucherService.getCollectedIds(userId);
  const groupOffers = offers
    .filter(
      (offer) =>
        offer.scope === 'vendor' &&
        offer.vendorId === vendorId &&
        (!offer.productIds?.length ||
          groupItems.some((item) =>
            offer.productIds.includes(item.productVariant?.productColor?.product?.id),
          )),
    )
    .sort((a, b) => Number(collectedIds.includes(b.id)) - Number(collectedIds.includes(a.id)));

  const handleApplyVendor = () => {
    const raw = (draft ?? vendorCodes.join(', ')).trim().toUpperCase();
    if (!raw) {
      pricing.setVendorCodes(vendorId, []);
      setDraft('');
      setError('');
      return;
    }

    const isPlatform = offers.some((o) => o.code === raw && o.scope === 'platform');
    if (isPlatform) {
      setError(
        `Mã "${raw}" là mã toàn sàn do Admin tạo. Vui lòng nhập ở ô Mã giảm giá toàn sàn bên dưới.`,
      );
      return;
    }

    const isOtherVendor = offers.some(
      (o) => o.code === raw && o.scope === 'vendor' && o.vendorId !== vendorId,
    );
    if (isOtherVendor) {
      setError(`Mã "${raw}" thuộc shop khác, không áp dụng cho shop này.`);
      return;
    }

    setError('');
    pricing.setVendorCodes(vendorId, [raw]);
    setDraft(raw);
  };

  const handleRemoveVendor = () => {
    pricing.setVendorCodes(vendorId, []);
    setDraft('');
    setError('');
  };

  return (
    <div
      className={
        compact
          ? 'space-y-2 text-xs pt-2.5 border-t border-light-border/70 dark:border-dark-border/70'
          : 'space-y-2 text-sm bg-light-bg/70 dark:bg-dark-bg/40 p-3 rounded-xl border border-light-border dark:border-dark-border'
      }
      data-vendor-pricing={vendorId}
    >
      <div className="flex items-center justify-between">
        <label
          htmlFor={`voucher-${vendorId}`}
          className="flex items-center gap-1.5 font-semibold text-xs text-light-text dark:text-dark-text"
        >
          <Ticket className="w-3.5 h-3.5 text-primary" />
          <span>{compact ? 'Voucher của Shop' : storeName}</span>
        </label>
        <span className="text-[10px] uppercase font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded">
          Shop
        </span>
      </div>

      <div className="flex gap-2">
        <input
          id={`voucher-${vendorId}`}
          aria-label={`Mã giảm giá ${storeName}`}
          placeholder="Nhập mã giảm giá của shop..."
          value={draft ?? vendorCodes.join(', ')}
          onChange={(event) => {
            setDraft(event.target.value.toUpperCase());
            setError('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              handleApplyVendor();
            }
          }}
          className="min-w-0 flex-1 rounded-lg border border-light-border dark:border-dark-border px-2.5 py-1.5 text-xs bg-white dark:bg-dark-card text-light-text dark:text-dark-text focus:ring-1 focus:ring-primary focus:border-primary outline-none"
        />
        <button
          type="button"
          disabled={pricing.loading}
          className="px-3 py-1.5 bg-primary hover:bg-primary-dark text-white font-semibold text-xs rounded-lg transition cursor-pointer shadow-xs disabled:opacity-50"
          onClick={handleApplyVendor}
        >
          {pricing.loading ? '...' : 'Áp dụng'}
        </button>
      </div>

      {error && (
        <p className="text-xs text-rose-500 font-medium" role="alert">
          {error}
        </p>
      )}

      {vendorCodes.length > 0 && (
        <div className="flex items-center justify-between text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
          <span className="flex items-center gap-1 font-medium">
            <Tag className="w-3 h-3 text-emerald-600" />
            Mã shop: <strong>{vendorCodes.join(', ')}</strong>
          </span>
          <button
            type="button"
            className="text-rose-600 hover:text-rose-700 font-semibold cursor-pointer ml-2 hover:underline"
            onClick={handleRemoveVendor}
          >
            Bỏ mã
          </button>
        </div>
      )}

      {groupOffers.length > 0 ? (
        <div className="space-y-1 pt-1">
          <span className="text-[11px] font-medium text-light-muted dark:text-dark-muted block">
            Mã shop có sẵn (bấm để chọn/bỏ):
          </span>
          <div className="flex flex-wrap gap-1.5">
            {groupOffers.map((offer) => {
              const isSelected = vendorCodes.includes(offer.code);
              const discountText =
                offer.discountType === 'percentage'
                  ? `-${Number(offer.discountValue)}%`
                  : `-${formatPrice(offer.discountValue)}`;
              return (
                <button
                  key={offer.id}
                  type="button"
                  aria-label={`Dùng mã ${offer.code}`}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition text-left ${
                    isSelected
                      ? 'bg-primary text-white border-primary'
                      : 'border-primary/30 text-primary bg-white/80 dark:bg-dark-card hover:bg-primary/10'
                  }`}
                  title={`${offer.name}${
                    offer.minOrderAmount ? ` · Đơn từ ${formatPrice(offer.minOrderAmount)}` : ''
                  }${
                    offer.maxDiscountAmount
                      ? ` · Giảm tối đa ${formatPrice(offer.maxDiscountAmount)}`
                      : ''
                  }`}
                  onClick={() => {
                    setError('');
                    if (isSelected) {
                      pricing.setVendorCodes(vendorId, []);
                      setDraft('');
                    } else {
                      pricing.setVendorCodes(vendorId, [offer.code]);
                      setDraft(offer.code);
                    }
                  }}
                >
                  <span className="font-bold">{offer.code}</span>{' '}
                  <span className="opacity-90">({discountText})</span>
                  {collectedIds.includes(offer.id) && (
                    <span className="ml-1 text-[10px] font-bold">★ Đã lưu</span>
                  )}
                  {offer.minOrderAmount ? (
                    <span className="block text-[10px] opacity-80">
                      Đơn từ {formatPrice(offer.minOrderAmount)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-light-muted dark:text-dark-muted">
          Shop chưa có mã công khai cho sản phẩm này (có thể bỏ trống hoặc nhập mã riêng).
        </p>
      )}
    </div>
  );
}

/**
 * Danh sách chọn mã giảm giá cho nhiều shop (giữ tương thích ngược).
 */
export default function VoucherPricing({ items, pricing }) {
  const offers = useVoucherOffers(
    items.map((item) => item.productVariant?.productColor?.product?.id),
  );
  const groups = [
    ...new Set(
      items.map((item) => item.productVariant?.productColor?.product?.vendorId || 'platform'),
    ),
  ];

  return (
    <section
      aria-label="Mã giảm giá shop"
      className="space-y-4 border-t border-light-border dark:border-dark-border pt-4"
    >
      <div className="flex items-center gap-2">
        <Store className="w-4 h-4 text-primary" />
        <h3 className="font-bold text-light-text dark:text-dark-text text-sm">
          Mã giảm giá từng shop
        </h3>
      </div>

      {groups.map((vendorId) => {
        const groupItems = items.filter(
          (item) =>
            (item.productVariant?.productColor?.product?.vendorId || 'platform') === vendorId,
        );
        const storeName =
          groupItems[0]?.productVariant?.productColor?.product?.vendor?.storeName ||
          'Cửa hàng MIVA';
        return (
          <VendorVoucherSelector
            key={vendorId}
            vendorId={vendorId}
            storeName={storeName}
            groupItems={groupItems}
            pricing={pricing}
            offers={offers}
          />
        );
      })}

      {pricing.loading && (
        <p role="status" className="text-xs text-light-muted dark:text-dark-muted">
          Đang tính giá sau giảm...
        </p>
      )}
      {pricing.error && (
        <div
          role="alert"
          className="text-xs text-rose-600 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900"
        >
          {pricing.error}{' '}
          <button
            type="button"
            className="underline font-semibold ml-1 cursor-pointer"
            onClick={pricing.refresh}
          >
            Thử lại
          </button>
        </div>
      )}
    </section>
  );
}
