import { useState, useEffect } from 'react';
import { Star, Loader2, Trash2 } from 'lucide-react';
import { reviewsApi } from '../../api';
import { formatDate } from '../../utils/formatHelpers';
import { PaginationFooter, useToast, useConfirm } from '../../components/ui';

export default function ReviewManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [reviews, setReviews] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);

  // Server-side pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 10;

  const requestKey = `${page}:${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let active = true;
    reviewsApi
      .getReviews({ page, itemPerPage: itemsPerPage })
      .then((res) => {
        if (!active) return;
        const data = res.data;
        setReviews(data.list || []);
        setTotalPages(data.totalPages || 1);
        setTotalItems(data.totalItems || 0);
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Không thể tải danh sách đánh giá');
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [page, itemsPerPage, requestKey, toast]);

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
        <p className="text-slate-500 dark:text-slate-400">{totalItems} đánh giá sản phẩm</p>
      </div>

      <div className="bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="overflow-x-auto">
          {loading ? (
             <div className="flex items-center justify-center py-20">
               <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
               <span className="ml-2 text-slate-500">Đang tải...</span>
             </div>
          ) : reviews.length === 0 ? (
            <div className="text-center py-20 text-slate-500 dark:text-slate-400">
              Không tìm thấy đánh giá nào.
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
                {reviews.map(review => {
                  const userName = review.client?.fullName || review.user?.fullName || 'Khách hàng';
                  const userEmail = review.client?.email || '';
                  const productName = review.product?.name || 'Sản phẩm không rõ';
                  return (
                    <tr key={review.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors">
                      <td className="px-4 py-3 text-sm text-slate-800 dark:text-slate-100">
                        <div className="font-medium">{userName}</div>
                        {userEmail && <div className="text-xs text-slate-400 dark:text-slate-500">{userEmail}</div>}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400">{productName}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} className={`w-4 h-4 ${i < review.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-200 dark:text-slate-700'}`} />
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400 max-w-xs truncate" title={review.content}>{review.content}</td>
                      <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">{formatDate(review.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <button className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded" title="Xóa" onClick={() => handleDelete(review.id)}>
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
