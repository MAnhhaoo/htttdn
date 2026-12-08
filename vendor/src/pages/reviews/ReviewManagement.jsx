import { useState, useEffect, useMemo } from 'react';
import { Star, Loader2, Search, Package, MessageSquare } from 'lucide-react';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import { reviewService } from '../../services/reviewService';
import { formatDate } from '../../utils/formatHelpers';
import { useToast } from '../../components/ui';

const RATING_FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: '5', label: '5 ★' },
  { id: '4', label: '4 ★' },
  { id: '3', label: '3 ★' },
  { id: '1-2', label: '1–2 ★' },
];

export default function ReviewManagement({ embedded = false, products = [] }) {
  const { toast } = useToast();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [selectedGroupKey, setSelectedGroupKey] = useState(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  useEffect(() => {
    let mounted = true;
    const fetchAllReviews = async () => {
      try {
        setLoading(true);
        const res = await reviewService.getVendorReviews();
        const allReviews = Array.isArray(res) ? res : res?.list || [];

        if (mounted) {
          setReviews(allReviews);
        }
      } catch {
        if (mounted) toast.error('Không tải được danh sách đánh giá');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchAllReviews();
    return () => {
      mounted = false;
    };
  }, [toast]);

  const productMetaById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );
  const productMetaByName = useMemo(
    () => new Map(products.map((p) => [(p.name || '').toLowerCase(), p])),
    [products],
  );

  const overallStatsByKey = useMemo(() => {
    const map = new Map();
    for (const r of reviews) {
      const name = r.productName || 'Sản phẩm của Shop';
      const key = r.productId || name.toLowerCase();
      const entry = map.get(key) || { sum: 0, count: 0 };
      entry.sum += Number(r.rating || 0);
      entry.count += 1;
      map.set(key, entry);
    }
    const result = new Map();
    for (const [key, { sum, count }] of map.entries()) {
      result.set(key, {
        overallCount: count,
        overallAvgRating: count > 0 ? sum / count : 0,
      });
    }
    return result;
  }, [reviews]);

  const isFiltered = ratingFilter !== 'all' || Boolean(debouncedSearch.trim());

  const filteredReviews = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return reviews.filter((r) => {
      const rating = Number(r.rating || 0);
      if (ratingFilter === '5' && rating !== 5) return false;
      if (ratingFilter === '4' && rating !== 4) return false;
      if (ratingFilter === '3' && rating !== 3) return false;
      if (ratingFilter === '1-2' && !(rating >= 1 && rating <= 2)) return false;

      if (!q) return true;
      return (
        (r.productName || '').toLowerCase().includes(q) ||
        (r.client?.fullName || r.user?.fullName || '').toLowerCase().includes(q) ||
        (r.content || '').toLowerCase().includes(q)
      );
    });
  }, [reviews, ratingFilter, debouncedSearch]);

  // Group filtered reviews by Product for Main–Sub display while preserving overall product rating
  const productGroups = useMemo(() => {
    const map = new Map();
    for (const r of filteredReviews) {
      const name = r.productName || 'Sản phẩm của Shop';
      const key = r.productId || name.toLowerCase();
      if (!map.has(key)) {
        const matchedProd =
          (r.productId && productMetaById.get(r.productId)) ||
          productMetaByName.get(name.toLowerCase()) ||
          null;
        map.set(key, {
          key,
          productId: r.productId || matchedProd?.id || null,
          productName: name,
          thumbnail: r.productImage || r.product?.thumbnail || matchedProd?.thumbnail || '',
          categoryName: matchedProd?.category?.name || '',
          reviews: [],
        });
      }
      map.get(key).reviews.push(r);
    }

    return [...map.values()]
      .map((group) => {
        const sortedReviews = [...group.reviews].sort(
          (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        );
        const overall = overallStatsByKey.get(group.key);
        const filteredSum = sortedReviews.reduce((acc, item) => acc + Number(item.rating || 0), 0);
        const filteredAvg = sortedReviews.length > 0 ? filteredSum / sortedReviews.length : 0;
        return {
          ...group,
          reviews: sortedReviews,
          count: sortedReviews.length,
          overallCount: overall?.overallCount ?? sortedReviews.length,
          avgRating: overall?.overallAvgRating ?? filteredAvg,
          latestAt: sortedReviews[0]?.createdAt || null,
        };
      })
      .sort((a, b) => b.count - a.count || new Date(b.latestAt || 0) - new Date(a.latestAt || 0));
  }, [filteredReviews, overallStatsByKey, productMetaById, productMetaByName]);

  const selectedGroup =
    productGroups.find((g) => g.key === selectedGroupKey) || productGroups[0] || null;

  if (loading) {
    return (
      <div className="flex h-[40vh] items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!embedded && (
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            Đánh giá Khách hàng
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Chọn từng dòng sản phẩm bên trái để xem toàn bộ đánh giá của khách hàng ở khung bên phải
          </p>
        </div>
      )}

      {/* Main - Sub Split Layout (45% / 55%) */}
      <div className="grid grid-cols-1 lg:grid-cols-[9fr_11fr] gap-5 items-start">
        {/* MAIN PANEL (45%): Product Rows */}
        <div className="min-w-0 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center bg-slate-50 dark:bg-slate-800 rounded-lg px-3 py-2 border border-slate-200 dark:border-slate-700">
              <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                placeholder="Tìm tên sản phẩm, khách hàng hoặc nội dung..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-transparent border-none outline-none text-xs w-full text-slate-800 dark:text-slate-200"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {RATING_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRatingFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    ratingFilter === f.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[calc(100vh-14rem)] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {productGroups.length === 0 ? (
              <div className="text-center py-14 px-4 text-sm text-slate-500 dark:text-slate-400">
                {reviews.length === 0
                  ? 'Gian hàng chưa nhận được đánh giá nào cho các sản phẩm.'
                  : 'Không tìm thấy sản phẩm nào khớp với bộ lọc hiện tại.'}
              </div>
            ) : (
              productGroups.map((group) => {
                const isSelected = selectedGroup?.key === group.key;
                return (
                  <button
                    key={group.key}
                    type="button"
                    onClick={() => setSelectedGroupKey(group.key)}
                    className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer border-l-[3px] ${
                      isSelected
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border-l-indigo-600 dark:border-l-indigo-400'
                        : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                      {group.thumbnail ? (
                        <img
                          src={group.thumbnail}
                          alt={group.productName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-4 h-4 text-slate-400" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {group.productName}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[11px]">
                        <span className="inline-flex items-center gap-0.5 font-bold text-amber-500">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {group.avgRating.toFixed(1)}
                        </span>
                        {group.categoryName && (
                          <span className="text-slate-400 truncate">• {group.categoryName}</span>
                        )}
                      </div>
                    </div>

                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                      {isFiltered
                        ? `${group.count}/${group.overallCount} đánh giá`
                        : `${group.overallCount} đánh giá`}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* SUB PANEL (55%): Customer Reviews for Selected Product */}
        <div className="min-w-0 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] flex flex-col overflow-hidden">
          {!selectedGroup ? (
            <div className="py-24 px-6 flex flex-col items-center justify-center text-center text-slate-400">
              <MessageSquare className="w-10 h-10 mb-2 opacity-30" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Chọn một sản phẩm ở danh sách bên trái để xem đánh giá của khách hàng
              </p>
            </div>
          ) : (
            <>
              {/* Selected Product Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                    {selectedGroup.thumbnail ? (
                      <img
                        src={selectedGroup.thumbnail}
                        alt={selectedGroup.productName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                      {selectedGroup.productName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {isFiltered
                        ? `Đang hiển thị ${selectedGroup.count} / ${selectedGroup.overallCount} đánh giá khớp bộ lọc`
                        : `${selectedGroup.overallCount} đánh giá từ khách hàng`}
                    </p>
                  </div>
                </div>

                <div
                  className="flex flex-col items-end shrink-0"
                  title="Điểm trung bình toàn bộ đánh giá của sản phẩm"
                >
                  <div className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60">
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                    <span className="text-sm font-extrabold text-amber-700 dark:text-amber-300">
                      {selectedGroup.avgRating.toFixed(1)}
                    </span>
                    <span className="text-xs text-amber-600/70 dark:text-amber-400/70">/ 5</span>
                  </div>
                  {isFiltered && (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      TB chung ({selectedGroup.overallCount})
                    </span>
                  )}
                </div>
              </div>

              {/* Reviews List */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {selectedGroup.reviews.map((review) => {
                  const customerName =
                    review.client?.fullName || review.user?.fullName || 'Khách hàng';
                  const initial = customerName.charAt(0).toUpperCase() || 'K';
                  return (
                    <div
                      key={review.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                              {customerName}
                            </p>
                            <div className="flex items-center gap-0.5 mt-0.5">
                              {[1, 2, 3, 4, 5].map((starIdx) => (
                                <Star
                                  key={starIdx}
                                  className={`w-3.5 h-3.5 ${
                                    starIdx <= Number(review.rating || 0)
                                      ? 'text-amber-400 fill-amber-400'
                                      : 'text-slate-200 dark:text-slate-700'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                          {formatDate(review.createdAt)}
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {review.content || 'Không có lời bình'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
