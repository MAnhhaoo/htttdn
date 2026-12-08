import { useState, useEffect, useMemo } from 'react';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import { Star, Loader2, Trash2, Search, X } from 'lucide-react';
import { reviewsApi } from '../../api';
import { formatDate } from '../../utils/formatHelpers';
import { Input, PaginationFooter, useToast, useConfirm } from '../../components/ui';

const RATING_OPTIONS = [
  { value: 'all', label: 'Tất cả' },
  { value: '5', label: '5★' },
  { value: '4', label: '4★' },
  { value: '3', label: '3★' },
  { value: '2', label: '2★' },
  { value: '1', label: '1★' },
];

export default function ReviewManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [reviews, setReviews] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [ratingFilter, setRatingFilter] = useState('all');
  const [expandedIds, setExpandedIds] = useState({});

  // Pagination state
  const [page, setPage] = useState(1);
  const [serverTotalPages, setServerTotalPages] = useState(1);
  const [serverTotalItems, setServerTotalItems] = useState(0);
  const itemsPerPage = 10;

  const hasFilter = Boolean(debouncedSearch.trim() || ratingFilter !== 'all');
  const filterKey = `${debouncedSearch}|${ratingFilter}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    if (page !== 1) setPage(1);
  }

  const requestKey = hasFilter ? `filtered:${reloadKey}` : `page:${page}:${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let active = true;

    const loadReviews = async () => {
      try {
        if (hasFilter) {
          const firstRes = await reviewsApi.getReviews({ page: 1, itemPerPage: 100 });
          if (!active) return;
          const firstData = firstRes.data || {};
          const firstList = firstData.list || [];
          const pages = Math.min(firstData.totalPages || 1, 5);
          if (pages > 1) {
            const restLists = await Promise.all(
              Array.from({ length: pages - 1 }, (_, idx) =>
                reviewsApi
                  .getReviews({ page: idx + 2, itemPerPage: 100 })
                  .then((r) => r.data?.list || [])
                  .catch(() => []),
              ),
            );
            if (!active) return;
            setReviews([...firstList, ...restLists.flat()]);
          } else {
            setReviews(firstList);
          }
          setServerTotalItems(firstData.totalItems || firstList.length);
          setServerTotalPages(firstData.totalPages || 1);
        } else {
          const res = await reviewsApi.getReviews({ page, itemPerPage });
          if (!active) return;
          const data = res.data || {};
          setReviews(data.list || []);
          setServerTotalPages(data.totalPages || 1);
          setServerTotalItems(data.totalItems || 0);
        }
      } catch (err) {
        if (active) {
          toast.error(err.response?.data?.message || 'Không thể tải danh sách đánh giá');
        }
      } finally {
        if (active) setLoadedKey(requestKey);
      }
    };

    loadReviews();
    return () => {
      active = false;
    };
  }, [hasFilter, page, itemsPerPage, requestKey, toast]);

  const filteredReviews = useMemo(() => {
    if (!hasFilter) return reviews;
    const q = debouncedSearch.trim().toLowerCase();
    const targetRating = ratingFilter === 'all' ? null : Number(ratingFilter);

    return reviews.filter((review) => {
      if (targetRating !== null && Number(review.rating) !== targetRating) {
        return false;
      }
      if (!q) return true;
      const userName = (review.client?.fullName || review.user?.fullName || '').toLowerCase();
      const userEmail = (review.client?.email || '').toLowerCase();
      const productName = (review.product?.name || '').toLowerCase();
      const content = (review.content || '').toLowerCase();
      return (
        userName.includes(q) ||
        userEmail.includes(q) ||
        productName.includes(q) ||
        content.includes(q)
      );
    });
  }, [hasFilter, reviews, debouncedSearch, ratingFilter]);

  const totalItems = hasFilter ? filteredReviews.length : serverTotalItems;
  const totalPages = hasFilter
    ? Math.max(1, Math.ceil(filteredReviews.length / itemsPerPage))
    : serverTotalPages;
  const displayedReviews = useMemo(() => {
    if (!hasFilter) return reviews;
    const start = (page - 1) * itemsPerPage;
    return filteredReviews.slice(start, start + itemsPerPage);
  }, [hasFilter, reviews, filteredReviews, page, itemsPerPage]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDelete = async (id) => {
    const ok = await confirm('Bạn có chắc chắn muốn xóa đánh giá này? Hành động này không thể hoàn tác.');
    if (!ok) return;
    try {
      await reviewsApi.deleteReview(id);
      toast.success('Đã xóa đánh giá thành công');
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa đánh giá thất bại');
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Kiểm duyệt Đánh giá Sao</h1>
        <p className="text-slate-500 dark:text-slate-400">
          {hasFilter
            ? `${totalItems} đánh giá phù hợp bộ lọc`
            : `${totalItems} đánh giá sản phẩm`}
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 mb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên khách, sản phẩm hoặc nội dung..."
            inputClassName="pl-9 pr-8"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {RATING_OPTIONS.map((opt) => {
            const isActive = ratingFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRatingFilter(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              <span className="ml-2 text-slate-500">Đang tải...</span>
            </div>
          ) : displayedReviews.length === 0 ? (
            <div className="text-center py-20 text-slate-500 dark:text-slate-400">
              {hasFilter
                ? 'Không tìm thấy đánh giá nào phù hợp với bộ lọc hiện tại.'
                : 'Không tìm thấy đánh giá nào.'}
            </div>
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Khách hàng</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Sản phẩm</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Đánh giá</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Nội dung</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Ngày tạo</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {displayedReviews.map((review) => {
                  const userName = review.client?.fullName || review.user?.fullName || 'Khách hàng';
                  const userEmail = review.client?.email || '';
                  const productName = review.product?.name || 'Sản phẩm không rõ';
                  const contentText = review.content || '';
                  const isLong = contentText.length > 90;
                  const isExpanded = Boolean(expandedIds[review.id]);

                  return (
                    <tr key={review.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors align-top">
                      <td className="px-4 py-3 text-sm text-slate-800 dark:text-slate-100">
                        <div className="font-medium">{userName}</div>
                        {userEmail && <div className="text-xs text-slate-400 dark:text-slate-500">{userEmail}</div>}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300 max-w-[200px]">
                        <span className="line-clamp-2">{productName}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1" aria-label={`${review.rating} trên 5 sao`}>
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} className={`w-4 h-4 ${i < review.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-200 dark:text-slate-700'}`} />
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300 max-w-md">
                        {contentText ? (
                          <div>
                            <p className={`whitespace-pre-wrap break-words ${!isExpanded && isLong ? 'line-clamp-2' : ''}`}>
                              {contentText}
                            </p>
                            {isLong && (
                              <button
                                type="button"
                                onClick={() => toggleExpand(review.id)}
                                className="mt-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                              >
                                {isExpanded ? 'Thu gọn' : 'Xem thêm'}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs italic text-slate-400">Không có bình luận</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDate(review.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          aria-label={`Xóa đánh giá của ${userName}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded cursor-pointer"
                          title="Xóa"
                          onClick={() => handleDelete(review.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <PaginationFooter
          page={page}
          totalPages={totalPages}
          totalItems={totalItems}
          onPageChange={setPage}
          itemLabel="đánh giá"
        />
      </div>
    </div>
  );
}
