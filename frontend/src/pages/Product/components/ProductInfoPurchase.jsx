import { Link } from 'react-router-dom';
import {
  ShoppingCart,
  Heart,
  Star,
  Zap,
  Loader2,
  Truck,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import QuantityInput from '../../../components/common/QuantityInput/QuantityInput';
import { formatPrice } from '../../../utils/formatPrice';
import { formatCompactSold } from '../../../utils/voucherPrice';
import {
  PreferredBadge,
  VoucherSerratedChip,
} from '../../../components/product/VoucherBadges';
import ProductPricePromoBox from './ProductPricePromoBox';

export default function ProductInfoPurchase({
  product,
  showPreferredBadge,
  totalReviews,
  avgRating,
  soldCount,
  deal,
  quantity,
  rawLineTotal,
  tier1PromoDiscount,
  currentPrice,
  activeProductPromo,
  vendorLocation,
  selectedColor,
  selectedVariant,
  isOutOfStock,
  isAdding,
  isBuyingNow,
  isFavorite,
  onVoucherChipClick,
  onColorSelect,
  onVariantSelect,
  onQuantityChange,
  onQuantityExceedMax,
  onAddToCart,
  onBuyNow,
  onToggleFavorite,
}) {
  return (
    <div className="flex flex-col">
      {/* Title with inline Yêu thích+ badge */}
      <h1 className="text-xl sm:text-2xl font-bold text-light-text dark:text-dark-text mb-3 leading-snug font-sans">
        {showPreferredBadge && <PreferredBadge size="md" />}
        <span>{product.name}</span>
      </h1>

      {/* Rating + Reviews + Sold Summary Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 text-xs sm:text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <a
            href="#product-reviews-section"
            className="inline-flex items-center gap-1.5 text-[#1A3A2C] dark:text-[#DEC47E] font-bold hover:opacity-80 transition-opacity"
          >
            <span className="underline underline-offset-4">
              {totalReviews > 0 ? avgRating.toFixed(1) : 'Chưa có đánh giá'}
            </span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                    totalReviews > 0 && star <= Math.round(avgRating)
                      ? 'fill-[#C9A84C] text-[#C9A84C]'
                      : 'text-gray-300 dark:text-gray-600'
                  }`}
                />
              ))}
            </div>
          </a>

          <span className="text-light-border dark:text-dark-border">|</span>

          <a
            href="#product-reviews-section"
            className="text-light-muted dark:text-dark-muted hover:text-[#1A3A2C] dark:hover:text-[#DEC47E] transition-colors"
          >
            <strong className="text-light-text dark:text-dark-text underline underline-offset-4">
              {totalReviews}
            </strong>{' '}
            Đánh Giá
          </a>

          <span className="text-light-border dark:text-dark-border">|</span>

          <span className="text-light-muted dark:text-dark-muted">
            Đã Bán{' '}
            <strong className="text-light-text dark:text-dark-text">
              {formatCompactSold(soldCount)}
            </strong>
          </span>
        </div>

        {product.category?.name && (
          <Link
            to={`/products?category=${product.category.slug}`}
            className="px-2.5 py-0.5 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-muted dark:text-dark-muted hover:text-primary rounded-full text-xs font-medium transition-colors"
          >
            {product.category.name}
          </Link>
        )}
      </div>

      {/* Promotional Price Banner */}
      <ProductPricePromoBox
        deal={deal}
        quantity={quantity}
        rawLineTotal={rawLineTotal}
        tier1PromoDiscount={tier1PromoDiscount}
      />

      {/* Structured Shopee-Style Detail Rows */}
      <div className="space-y-4 text-sm mb-6">
        {/* Active Annual Campaign Product Promotion (Tier 1 KM SP) */}
        {activeProductPromo && (
          <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold">
              <Zap className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Chương trình [{activeProductPromo.year}] {activeProductPromo.campaignName}
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-600 text-white font-bold">
              Giảm{' '}
              {activeProductPromo.discountType === 'percentage'
                ? `${activeProductPromo.discountValue}%`
                : formatPrice(activeProductPromo.discountValue)}{' '}
              tự động tại Giỏ hàng
            </span>
          </div>
        )}

        {/* Shop Voucher Chips Row */}
        {deal.shopOffers.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
            <span className="w-32 shrink-0 text-light-muted dark:text-dark-muted text-xs sm:text-sm sm:pt-1">
              Mã Giảm Giá Của Shop
            </span>
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              {deal.shopOffers.map((offer) => {
                const isEligible = Number(offer.minOrderAmount || 0) <= deal.originalTotal;
                const isSelected = deal.vendorOffer?.code === offer.code;
                return (
                  <VoucherSerratedChip
                    key={offer.id || offer.code}
                    offer={offer}
                    selected={isSelected}
                    eligible={isEligible}
                    onClick={() => onVoucherChipClick(offer)}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Platform Voucher Chips Row */}
        {deal.platformOffers.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
            <span className="w-32 shrink-0 text-light-muted dark:text-dark-muted text-xs sm:text-sm sm:pt-1">
              Ưu Đãi Toàn Sàn
            </span>
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              {deal.platformOffers.map((offer) => {
                const isEligible = Number(offer.minOrderAmount || 0) <= deal.originalTotal;
                const isSelected = deal.platformOffer?.code === offer.code;
                return (
                  <VoucherSerratedChip
                    key={offer.id || offer.code}
                    offer={offer}
                    selected={isSelected}
                    eligible={isEligible}
                    onClick={() => onVoucherChipClick(offer)}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Shipping Row */}
        <div className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-4">
          <span className="w-32 shrink-0 text-light-muted dark:text-dark-muted text-xs sm:text-sm">
            Vận Chuyển
          </span>
          <div className="flex items-start gap-2 flex-1">
            <Truck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <p className="font-medium text-light-text dark:text-dark-text">
                Miễn phí vận chuyển toàn quốc cho mọi đơn hàng
              </p>
              <p className="text-xs text-light-muted dark:text-dark-muted mt-0.5">
                Giao từ {vendorLocation} • Nhận hàng nhanh trong 2–4 ngày
              </p>
            </div>
          </div>
        </div>

        {/* Buyer Protection Row */}
        <div className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-4">
          <span className="w-32 shrink-0 text-light-muted dark:text-dark-muted text-xs sm:text-sm">
            An Tâm Mua Sắm
          </span>
          <details className="group flex-1 text-xs sm:text-sm">
            <summary className="list-none inline-flex items-center gap-1.5 cursor-pointer text-light-text dark:text-dark-text font-medium select-none">
              <ShieldCheck className="w-4 h-4 text-[#2A5C4A] dark:text-[#C9A84C] shrink-0" />
              <span>Hỗ trợ hủy đơn linh hoạt trước khi giao • Cam kết chính hãng 100%</span>
              <ChevronDown className="w-3.5 h-3.5 text-light-muted group-open:rotate-180 transition-transform" />
            </summary>
            <p className="mt-1.5 pl-5.5 text-xs text-light-muted dark:text-dark-muted leading-relaxed">
              Hỗ trợ hủy đơn hàng linh hoạt trước khi đơn vị vận chuyển tiếp nhận giao hàng và hoàn tiền minh bạch đối với các đơn đã thanh toán trước. Cam kết chính hãng 100% trên sàn MIVA.
            </p>
          </details>
        </div>
      </div>

      <div className="w-full h-[1px] bg-light-border dark:bg-dark-border mb-6" />

      {/* Colors Row */}
      {product.colors?.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4 mb-5">
          <span className="w-32 shrink-0 text-light-muted dark:text-dark-muted text-xs sm:text-sm sm:pt-2">
            Màu Sắc
          </span>
          <div className="flex flex-wrap gap-2.5 flex-1">
            {product.colors.map((colorOption) => {
              const isSelected = selectedColor?.id === colorOption.id;
              return (
                <button
                  key={colorOption.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onColorSelect(colorOption)}
                  className={`px-4 py-2 text-xs sm:text-sm font-medium border rounded-lg transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#1A3A2C] bg-[#EEF5F1] dark:border-[#C9A84C] dark:bg-[#1A3A2C]/50 text-[#1A3A2C] dark:text-[#F5ECD7] font-semibold'
                      : 'border-light-border dark:border-dark-border text-light-text dark:text-dark-text hover:border-[#2A5C4A] dark:hover:border-[#C9A84C]/60'
                  }`}
                >
                  {colorOption.color}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Variants / Sizes Row */}
      {selectedColor?.variants?.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4 mb-5">
          <span className="w-32 shrink-0 text-light-muted dark:text-dark-muted text-xs sm:text-sm sm:pt-2">
            Phân Loại
          </span>
          <div className="flex flex-wrap gap-2.5 flex-1">
            {selectedColor.variants.map((variant) => {
              const isSelected = selectedVariant?.id === variant.id;
              const isAvailable = variant.stock > 0;
              return (
                <button
                  key={variant.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => isAvailable && onVariantSelect(variant)}
                  disabled={!isAvailable}
                  className={`min-w-[68px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-all text-center ${
                    isSelected
                      ? 'border-[#1A3A2C] bg-[#EEF5F1] dark:border-[#C9A84C] dark:bg-[#1A3A2C]/50 text-[#1A3A2C] dark:text-[#F5ECD7] font-semibold cursor-pointer'
                      : isAvailable
                        ? 'border-light-border dark:border-dark-border text-light-text dark:text-dark-text hover:border-[#2A5C4A] dark:hover:border-[#C9A84C]/60 cursor-pointer'
                        : 'border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 text-gray-400 dark:text-gray-500 cursor-not-allowed line-through'
                  }`}
                >
                  {variant.size}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quantity + Stock Row */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 mb-7">
        <span className="w-32 shrink-0 text-light-muted dark:text-dark-muted text-xs sm:text-sm">
          Số Lượng
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <QuantityInput
            value={quantity}
            min={1}
            max={selectedVariant?.stock || 1}
            disabled={isOutOfStock}
            ariaLabel="số lượng sản phẩm"
            onChange={onQuantityChange}
            onExceedMax={onQuantityExceedMax}
          />

          {selectedVariant && (
            <span className="text-xs sm:text-sm text-light-muted dark:text-dark-muted">
              {selectedVariant.stock > 0
                ? `${selectedVariant.stock} sản phẩm có sẵn`
                : 'Hết hàng'}
            </span>
          )}
        </div>
      </div>

      {/* Dual CTA Buttons (Thêm Vào Giỏ Hàng + Mua Với Voucher <số tiền> + Yêu thích) */}
      <div className="mt-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <button
          type="button"
          onClick={onAddToCart}
          disabled={isOutOfStock || isAdding || isBuyingNow}
          className="flex-1 h-13 sm:h-14 px-5 border border-[#1A3A2C] bg-[#EEF5F1] dark:border-[#579678] dark:bg-[#1A3A2C]/40 text-[#1A3A2C] dark:text-[#DCEAE2] hover:bg-[#DCEAE2] dark:hover:bg-[#1A3A2C]/70 font-semibold rounded-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isAdding ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <ShoppingCart className="w-5 h-5" />
          )}
          <span>{isAdding ? 'Đang thêm...' : 'Thêm Vào Giỏ Hàng'}</span>
        </button>

        <button
          type="button"
          onClick={onBuyNow}
          disabled={isOutOfStock || isAdding || isBuyingNow}
          className="flex-1 h-13 sm:h-14 px-5 bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white font-bold rounded-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-[#1A3A2C]/20 active:scale-98 cursor-pointer"
        >
          {isBuyingNow ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Đang xử lý...</span>
            </>
          ) : isOutOfStock ? (
            <span>Hết hàng</span>
          ) : deal.hasDiscount ? (
            <div className="flex flex-col items-center leading-tight">
              <span className="text-xs font-medium text-[#EAD8A6]">Mua Với Voucher</span>
              <span className="text-base sm:text-lg font-extrabold">
                {formatPrice(deal.totalAmount)}
              </span>
            </div>
          ) : (
            <>
              <Zap className="w-5 h-5 text-[#DEC47E]" />
              <span>Mua Ngay · {formatPrice(deal.originalTotal || currentPrice)}</span>
            </>
          )}
        </button>

        <button
          type="button"
          aria-pressed={isFavorite}
          onClick={onToggleFavorite}
          className={`h-13 sm:h-14 sm:w-14 px-4 sm:px-0 border rounded-lg flex items-center justify-center transition-all shrink-0 cursor-pointer ${
            isFavorite
              ? 'border-[#C9A84C] bg-[#FBF7EC] dark:bg-[#C9A84C]/15 text-[#C9A84C]'
              : 'border-light-border dark:border-dark-border text-light-muted hover:text-[#C9A84C] hover:border-[#C9A84C] hover:bg-[#FBF7EC] dark:hover:bg-[#C9A84C]/15'
          }`}
          title={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
          aria-label={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
        >
          <Heart className={`w-5 h-5 sm:w-6 sm:h-6 ${isFavorite ? 'fill-current' : ''}`} />
        </button>
      </div>
    </div>
  );
}
