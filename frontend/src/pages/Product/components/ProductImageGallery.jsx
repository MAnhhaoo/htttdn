import { ChevronLeft, ChevronRight, Package } from 'lucide-react';
import {
  DiscountCornerBadge,
  PromoImageRibbon,
} from '../../../components/product/VoucherBadges';

export default function ProductImageGallery({
  productName,
  images,
  currentImageIndex,
  mainImageUrl,
  mainImgError,
  onMainImgError,
  onImageNav,
  onSelectImage,
  deal,
  isOutOfStock,
}) {
  return (
    <div className="space-y-4">
      {/* Main Image */}
      <div className="relative aspect-square bg-light-surface dark:bg-dark-surface rounded-2xl overflow-hidden border border-light-border dark:border-dark-border group">
        {mainImageUrl && !mainImgError ? (
          <img
            key={mainImageUrl}
            src={mainImageUrl}
            alt={productName}
            className="w-full h-full object-cover gallery-fade-in"
            onError={onMainImgError}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent">
            <Package className="w-16 h-16 text-primary/20" strokeWidth={1} />
            <span className="text-sm text-light-muted dark:text-dark-muted">Chưa có ảnh</span>
          </div>
        )}

        {/* Top-right Discount Corner Badge */}
        {deal.hasDiscount && (
          <DiscountCornerBadge
            percent={deal.discountPercent}
            className="absolute top-0 right-0 z-10 text-sm px-3 py-1"
          />
        )}

        {/* Bottom-left Promotional Ribbon */}
        {!isOutOfStock && (
          <PromoImageRibbon
            hasShopOffer={deal.shopOffers.length > 0}
            hasPlatformOffer={deal.platformOffers.length > 0}
            hasDiscount={deal.hasDiscount}
          />
        )}

        {/* Navigation Arrows */}
        {images.length > 1 && (
          <>
            <button
              onClick={() => onImageNav(-1)}
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 dark:bg-dark-card/80 backdrop-blur-sm border border-light-border/50 dark:border-dark-border/50 flex items-center justify-center text-light-text dark:text-dark-text hover:bg-white dark:hover:bg-dark-card hover:shadow-lg transition-all opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
              aria-label="Ảnh trước"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={() => onImageNav(1)}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 dark:bg-dark-card/80 backdrop-blur-sm border border-light-border/50 dark:border-dark-border/50 flex items-center justify-center text-light-text dark:text-dark-text hover:bg-white dark:hover:bg-dark-card hover:shadow-lg transition-all opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
              aria-label="Ảnh tiếp theo"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Image counter badge */}
        {images.length > 1 && (
          <div className="absolute bottom-3 right-3 px-3 py-1 rounded-full bg-black/45 text-white text-xs font-medium backdrop-blur-sm z-10">
            {currentImageIndex + 1} / {images.length}
          </div>
        )}
      </div>

      {/* Thumbnail Strip */}
      {images.length > 1 && (
        <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1">
          {images.map((img, idx) => (
            <button
              key={idx}
              onClick={() => onSelectImage(idx)}
              className={`shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 transition-all duration-200 cursor-pointer ${
                currentImageIndex === idx
                  ? 'border-[#1A3A2C] dark:border-[#C9A84C] shadow-md shadow-[#1A3A2C]/20 ring-1 ring-[#C9A84C]/35'
                  : 'border-transparent hover:border-light-border dark:hover:border-dark-border opacity-70 hover:opacity-100'
              }`}
              aria-label={`Xem ảnh ${idx + 1}`}
            >
              <img src={img} alt="" className="w-full h-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
