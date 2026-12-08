import { Link } from 'react-router-dom';
import { Store } from 'lucide-react';

export default function ProductVendorCard({ vendor, vendorProfile }) {
  if (!vendor) return null;

  return (
    <div className="mt-8 bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl p-6 sm:p-7 shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Avatar + Store Name + View Shop Button */}
        <div className="flex items-center gap-4 sm:gap-5 min-w-[260px]">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-primary/20 bg-gray-100 dark:bg-dark-surface shadow-sm flex items-center justify-center shrink-0">
            {vendor.avatarUrl ? (
              <img
                src={vendor.avatarUrl}
                alt={vendor.storeName || vendor.fullName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src =
                    'https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=150&auto=format&fit=crop&q=80';
                }}
              />
            ) : (
              <Store className="w-8 h-8 text-primary" />
            )}
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-base sm:text-lg text-light-text dark:text-dark-text tracking-tight">
              {vendor.storeName || vendor.fullName || 'Cửa hàng đối tác'}
            </h3>

            <div>
              <Link
                to={`/shop/${vendor.id}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-light-border dark:border-dark-border text-light-text dark:text-dark-text hover:bg-light-surface dark:hover:bg-dark-surface text-xs font-semibold transition-colors"
              >
                <Store className="w-3.5 h-3.5 text-primary" />
                Xem Shop
              </Link>
            </div>
          </div>
        </div>

        {/* Middle Divider */}
        <div className="hidden lg:block w-[1px] h-16 bg-light-border dark:bg-dark-border" />

        {/* Right: Stats Grid */}
        <div className="grid grid-cols-3 gap-y-3.5 gap-x-6 sm:gap-x-8 text-xs text-light-muted dark:text-dark-muted flex-1 lg:max-w-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
            <span>Đánh Giá</span>
            <span className="font-semibold text-[#1A3A2C] dark:text-[#DEC47E]">
              {Number(vendorProfile?.stats?.reviewCount || 0) > 0
                ? `${Number(vendorProfile?.stats?.rating || 0).toFixed(1)} ★ (${vendorProfile.stats.reviewCount})`
                : 'Chưa có đánh giá'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
            <span>Sản Phẩm</span>
            <span className="font-semibold text-[#1A3A2C] dark:text-[#DEC47E]">
              {vendorProfile?.stats?.totalProducts || 0}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
            <span>Tham Gia</span>
            <span className="font-semibold text-[#1A3A2C] dark:text-[#DEC47E]">
              {vendorProfile?.stats?.joinedText || 'Gần đây'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
