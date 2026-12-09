import { useState, useEffect } from 'react';
import {
  Search,
  Edit,
  Lock,
  Unlock,
  Plus,
  Loader2,
  RotateCcw,
  Tags,
  Package,
  Calendar,
  Store,
} from 'lucide-react';
import { categoriesApi, productsApi } from '../../api';
import { formatDate, formatCurrency } from '../../utils/formatHelpers';
import { Button, Badge, PaginationFooter, useToast, useConfirm } from '../../components/ui';
import { usePaginatedCacheList } from '../../hooks/usePaginatedCacheList';
import CategoryFormModal from './CategoryFormModal';
import CategoryProductDetailModal from './CategoryProductDetailModal';

export default function CategoryManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const {
    list: categories,
    search,
    setSearch,
    loading,
    page,
    setPage,
    totalPages,
    totalItems,
    reusedFromCache,
    fetchList: fetchCategories,
    handleResetAndReuseList,
  } = usePaginatedCacheList({
    fetcher: categoriesApi.getCategories,
    itemsPerPage: 10,
    realtimeEvent: 'miva:categories',
  });

  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [productsByCategory, setProductsByCategory] = useState({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [categoryToEdit, setCategoryToEdit] = useState(null);
  const [viewingProduct, setViewingProduct] = useState(null);
  const [togglingProductId, setTogglingProductId] = useState(null);

  const selectedCategory =
    categories.find((c) => c.id === selectedCategoryId) || categories[0] || null;
  const activeCategoryId = selectedCategory?.id || null;
  const categoryProducts = activeCategoryId ? productsByCategory[activeCategoryId] : undefined;
  const loadingProducts = Boolean(activeCategoryId && categoryProducts === undefined);

  useEffect(() => {
    if (!activeCategoryId || productsByCategory[activeCategoryId] !== undefined) return;
    let active = true;
    productsApi
      .getAdminProducts({ category: activeCategoryId, page: 1, itemPerPage: 100 })
      .then((res) => {
        if (!active) return;
        const raw = res?.data ?? res;
        const list = Array.isArray(raw) ? raw : raw?.list || raw?.data?.list || [];
        setProductsByCategory((prev) => ({ ...prev, [activeCategoryId]: list }));
      })
      .catch(() => {
        if (active) {
          setProductsByCategory((prev) => ({ ...prev, [activeCategoryId]: [] }));
        }
      });

    return () => {
      active = false;
    };
  }, [activeCategoryId, productsByCategory]);

  const handleAddClick = () => {
    setCategoryToEdit(null);
    setIsModalOpen(true);
  };

  const handleEditClick = (category) => {
    setCategoryToEdit(category);
    setIsModalOpen(true);
  };

  const handleToggleLock = async (category) => {
    const isLocked = category.status === 'inactive' || Boolean(category.deletedAt);
    const actionText = isLocked ? 'mở khóa' : 'khóa';
    const ok = await confirm(`Bạn có chắc chắn muốn ${actionText} loại sản phẩm "${category.name}"?`);
    if (!ok) return;
    try {
      await categoriesApi.toggleLock(category.id);
      toast.success(`Đã ${actionText} loại sản phẩm "${category.name}" thành công`);
      fetchCategories(true);
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          `${actionText.charAt(0).toUpperCase() + actionText.slice(1)} loại sản phẩm thất bại`,
      );
    }
  };

  const handleToggleProductStatus = async (prod, e) => {
    e?.stopPropagation();
    if (!prod || togglingProductId === prod.id) return;
    const isCurrentlyActive = prod.status === 'active';
    const nextStatus = isCurrentlyActive ? 'inactive' : 'active';
    const actionLabel = isCurrentlyActive ? 'khóa bán' : 'mở bán lại';
    const ok = await confirm(
      `Bạn có chắc chắn muốn ${actionLabel} sản phẩm "${prod.name}"?`,
    );
    if (!ok) return;

    try {
      setTogglingProductId(prod.id);
      await productsApi.updateProductStatus(prod.id, nextStatus);
      toast.success(`Đã ${actionLabel} sản phẩm "${prod.name}" thành công`);

      // Cập nhật trạng thái in-place để không bị reload/mất vị trí cuộn
      setProductsByCategory((prev) => {
        const next = { ...prev };
        for (const catId of Object.keys(next)) {
          if (Array.isArray(next[catId])) {
            next[catId] = next[catId].map((item) =>
              item.id === prod.id ? { ...item, status: nextStatus } : item,
            );
          }
        }
        return next;
      });
      setViewingProduct((prev) =>
        prev?.id === prod.id ? { ...prev, status: nextStatus } : prev,
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message || `Không thể ${actionLabel} sản phẩm này`,
      );
    } finally {
      setTogglingProductId(null);
    }
  };

  const handleSave = async (savedData) => {
    try {
      if (categoryToEdit) {
        await categoriesApi.updateCategory(categoryToEdit.id, savedData);
        toast.success('Đã cập nhật loại sản phẩm thành công');
      } else {
        await categoriesApi.createCategory(savedData);
        toast.success('Đã thêm loại sản phẩm mới thành công');
      }
      setIsModalOpen(false);
      fetchCategories(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lưu loại sản phẩm thất bại');
    }
  };

  const isFiltered = Boolean(search.trim() || page !== 1);
  const isSelectedLocked = selectedCategory
    ? selectedCategory.status === 'inactive' || Boolean(selectedCategory.deletedAt)
    : false;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Quản lý Loại sản phẩm</h1>
            {reusedFromCache && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800">
                ⚡ Tái sử dụng DS gốc (Cache)
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {totalItems} loại sản phẩm • Nhấn chọn một loại bên trái để xem chi tiết &amp; danh sách sản phẩm bên phải
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isFiltered && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleResetAndReuseList()}
              className="flex items-center gap-1.5 border-indigo-200 text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Bỏ tìm kiếm
            </Button>
          )}
          <Button icon={Plus} onClick={handleAddClick}>
            Thêm loại sản phẩm
          </Button>
        </div>
      </div>

      {/* Main - Sub Split Layout (60% Main / 40% Sub) */}
      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-5 items-start">
        {/* MAIN PANEL: Category List */}
        <div className="min-w-0 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg px-3 py-2">
              <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                placeholder="Tìm kiếm loại sản phẩm..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-transparent border-none outline-none text-sm w-full dark:text-slate-200"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                <span className="ml-2 text-xs text-slate-500">Đang tải...</span>
              </div>
            ) : categories.length === 0 ? (
              <div className="text-center py-16 text-sm text-slate-500 dark:text-slate-400">
                Không tìm thấy loại sản phẩm nào.
              </div>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                    <th className="px-3.5 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                      Loại sản phẩm
                    </th>
                    <th className="px-3.5 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase text-right">
                      Trạng thái
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {categories.map((cat) => {
                    const isLocked = cat.status === 'inactive' || Boolean(cat.deletedAt);
                    const isSelected = activeCategoryId === cat.id;
                    return (
                      <tr
                        key={cat.id}
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={`transition-colors cursor-pointer border-l-[3px] ${
                          isSelected
                            ? 'bg-[#EEF5F1]/80 dark:bg-[#1A3A2C]/35 border-l-[#1A3A2C] dark:border-l-[#C9A84C]'
                            : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="px-3.5 py-3">
                          <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {cat.name}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                            /{cat.slug}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-right whitespace-nowrap">
                          <Badge variant={isLocked ? 'default' : 'success'}>
                            {isLocked ? 'Đã khóa' : 'Hoạt động'}
                          </Badge>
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
            itemLabel="loại sản phẩm"
          />
        </div>

        {/* SUB PANEL: Category Detail & Products */}
        <div className="min-w-0 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] flex flex-col overflow-hidden">
          {!selectedCategory ? (
            <div className="flex flex-col items-center justify-center py-24 text-slate-400 text-sm">
              <Tags className="w-10 h-10 mb-2 opacity-30" />
              <span>Chọn một loại sản phẩm ở danh sách bên trái để xem chi tiết</span>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate">
                      {selectedCategory.name}
                    </h2>
                    <Badge variant={isSelectedLocked ? 'default' : 'success'}>
                      {isSelectedLocked ? 'Đã khóa' : 'Hoạt động'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-400 font-mono mt-0.5 truncate">
                    ID: {selectedCategory.id}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={Edit}
                    onClick={() => handleEditClick(selectedCategory)}
                  >
                    Chỉnh sửa
                  </Button>
                  <Button
                    variant={isSelectedLocked ? 'primary' : 'danger'}
                    size="sm"
                    icon={isSelectedLocked ? Unlock : Lock}
                    onClick={() => handleToggleLock(selectedCategory)}
                  >
                    {isSelectedLocked ? 'Mở khóa' : 'Khóa'}
                  </Button>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {/* Metadata Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <div className="text-slate-400 flex items-center gap-1 mb-0.5">
                      <Package className="w-3.5 h-3.5" /> Sản phẩm thuộc loại
                    </div>
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      {loadingProducts
                        ? '...'
                        : `${(categoryProducts || []).length} SP (${(categoryProducts || []).filter((p) => p.status === 'active').length} đang bán)`}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <div className="text-slate-400 flex items-center gap-1 mb-0.5">
                      <Calendar className="w-3.5 h-3.5" /> Ngày tạo
                    </div>
                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatDate(selectedCategory.createdAt)}
                    </div>
                  </div>
                </div>

                {/* Products belonging to this category */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-indigo-600" />
                    Sản phẩm thuộc loại &ldquo;{selectedCategory.name}&rdquo;
                  </h3>

                  {loadingProducts ? (
                    <div className="flex items-center justify-center py-10 text-xs text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin mr-2 text-indigo-500" />
                      Đang tải danh sách sản phẩm...
                    </div>
                  ) : !categoryProducts || categoryProducts.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                      Chưa có sản phẩm nào đang mở bán trong loại sản phẩm này.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                      {categoryProducts.map((prod) => {
                        const isProdActive = prod.status === 'active';
                        const isProdToggling = togglingProductId === prod.id;
                        return (
                          <div
                            key={prod.id}
                            onClick={() => setViewingProduct(prod)}
                            className="px-3 py-2.5 flex items-center gap-3 hover:bg-[#EEF5F1]/50 dark:hover:bg-[#1A3A2C]/25 cursor-pointer transition-colors"
                            title="Bấm để xem chi tiết sản phẩm"
                          >
                            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                              {prod.thumbnail ? (
                                <img src={prod.thumbnail} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <Package className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                  {prod.name}
                                </p>
                                {!isProdActive && (
                                  <Badge
                                    variant={prod.status === 'inactive' ? 'error' : 'warning'}
                                    className="!text-[10px] !py-0 !px-1.5 shrink-0"
                                  >
                                    {prod.status === 'inactive' ? 'Đã khóa' : 'Nháp'}
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                                <span className="inline-flex items-center gap-1 truncate">
                                  <Store className="w-3 h-3 shrink-0" />
                                  {prod.vendor?.storeName || prod.vendor?.fullName || 'Hệ thống MIVA'}
                                </span>
                                <span>• Kho: {prod.totalStock ?? 0}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                  {formatCurrency(prod.minPrice || 0)}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isProdToggling}
                                onClick={(e) => handleToggleProductStatus(prod, e)}
                                title={isProdActive ? 'Khóa bán sản phẩm' : 'Mở bán lại sản phẩm'}
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                                  isProdActive
                                    ? 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                                    : 'border-emerald-200 dark:border-emerald-800 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100'
                                }`}
                              >
                                {isProdToggling ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : isProdActive ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <CategoryFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSave}
        categoryToEdit={categoryToEdit}
      />

      <CategoryProductDetailModal
        isOpen={Boolean(viewingProduct)}
        onClose={() => setViewingProduct(null)}
        product={viewingProduct}
        toggling={Boolean(viewingProduct && togglingProductId === viewingProduct.id)}
        onToggleStatus={(prod) => handleToggleProductStatus(prod)}
      />
    </div>
  );
}
