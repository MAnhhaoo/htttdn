import { Star, MessageSquare } from 'lucide-react';

export default function ProductReviewsSection({
  totalReviews,
  avgRating,
  starCounts,
  selectedStarFilter,
  onSelectStarFilter,
  reviewsLoading,
  filteredReviews,
}) {
  return (
    <section
      id="product-reviews-section"
      className="mt-8 bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl p-6 sm:p-8 shadow-sm"
    >
      <div className="flex items-center gap-2.5 mb-6">
        <MessageSquare className="w-6 h-6 text-primary" />
        <h2 className="text-xl sm:text-2xl font-bold text-light-text dark:text-dark-text">
          Đánh Giá Sản Phẩm
        </h2>
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary">
          {totalReviews}
        </span>
      </div>

      {/* Rating Overview & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center gap-6 p-5 sm:p-6 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40 mb-6">
        <div className="flex flex-col items-center justify-center min-w-[160px] md:border-r border-amber-200/80 dark:border-amber-800/50 md:pr-6">
          <div className="text-3xl sm:text-4xl font-black text-amber-500">
            {totalReviews > 0 ? avgRating.toFixed(1) : '0.0'}
            <span className="text-lg font-semibold text-light-muted dark:text-dark-muted"> / 5</span>
          </div>
          <div className="flex items-center gap-1 my-1.5">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-5 h-5 ${
                  totalReviews > 0 && star <= Math.round(avgRating)
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-gray-300 dark:text-gray-600'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-light-muted dark:text-dark-muted">
            ({totalReviews} lượt đánh giá)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <button
            type="button"
            onClick={() => onSelectStarFilter(0)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
              selectedStarFilter === 0
                ? 'border-primary bg-primary text-white shadow-sm'
                : 'border-light-border dark:border-dark-border bg-white dark:bg-dark-surface text-light-text dark:text-dark-text hover:border-primary/50'
            }`}
          >
            Tất cả ({totalReviews})
          </button>
          {[5, 4, 3, 2, 1].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => onSelectStarFilter(star)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-all inline-flex items-center gap-1 ${
                selectedStarFilter === star
                  ? 'border-primary bg-primary text-white shadow-sm'
                  : 'border-light-border dark:border-dark-border bg-white dark:bg-dark-surface text-light-text dark:text-dark-text hover:border-primary/50'
              }`}
            >
              <span>{star} Sao</span>
              <span className="opacity-75">({starCounts[star] || 0})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Review Items */}
      {reviewsLoading ? (
        <div className="py-12 text-center text-sm text-light-muted dark:text-dark-muted">
          Đang tải đánh giá sản phẩm...
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="py-12 text-center">
          <Star className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-2 stroke-1" />
          <p className="text-sm font-medium text-light-muted dark:text-dark-muted">
            {totalReviews === 0
              ? 'Chưa có đánh giá nào cho sản phẩm này.'
              : `Không có đánh giá ${selectedStarFilter} sao nào.`}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-light-border dark:divide-dark-border">
          {filteredReviews.map((rev) => {
            const clientName = rev.client?.fullName || 'Khách hàng MIVA';
            const clientAvatar = rev.client?.avatarUrl;
            const variantColor = rev.orderDetail?.productVariant?.productColor?.color;
            const variantSize = rev.orderDetail?.productVariant?.size;
            const reviewDate = rev.createdAt
              ? new Date(rev.createdAt).toLocaleDateString('vi-VN', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';

            return (
              <div key={rev.id} className="py-5 first:pt-2 last:pb-2 flex gap-4">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-primary/10 border border-primary/20 text-primary font-bold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                  {clientAvatar ? (
                    <img
                      src={clientAvatar}
                      alt={clientName}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    clientName.charAt(0).toUpperCase()
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-light-text dark:text-dark-text">
                      {clientName}
                    </span>
                    {reviewDate && (
                      <span className="text-xs text-light-muted dark:text-dark-muted">
                        {reviewDate}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 mt-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3.5 h-3.5 ${
                          star <= Number(rev.rating)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-gray-300 dark:text-gray-600'
                        }`}
                      />
                    ))}
                  </div>

                  {(variantColor || variantSize) && (
                    <p className="text-xs text-light-muted dark:text-dark-muted mt-1">
                      Phân loại hàng:{' '}
                      {[variantColor && `Màu ${variantColor}`, variantSize && `Size ${variantSize}`]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  )}

                  {rev.content && (
                    <p className="mt-2.5 text-sm text-light-text dark:text-dark-text leading-relaxed whitespace-pre-line">
                      {rev.content}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
