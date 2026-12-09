import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { SlidersHorizontal, X, ChevronRight, Search } from 'lucide-react';
import { useProducts } from '../../hooks/useProducts';
import { useCategories } from '../../hooks/useCategories';
import { parseOrSearchTerms } from '../../utils/smartSearch';
import ProductGrid from '../../components/product/ProductGrid/ProductGrid';
import ProductSearchFilterPanel from './components/ProductSearchFilterPanel';

const ITEMS_PER_PAGE = 12;
const INITIAL_VISIBLE_CATEGORIES = 5;

export default function ProductSearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const productGridRef = useRef(null);
  const catalogContentRef = useRef(null);
  const sidebarScrollRef = useRef(null);

  // Read URL params
  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const createdAfter = searchParams.get('createdAfter') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const inStockOnly = searchParams.get('inStockOnly') === 'true';
  const onSaleOnly = searchParams.get('onSaleOnly') === 'true';
  const sortBy = searchParams.get('sortBy') || 'newest';
  const page = parseInt(searchParams.get('page') || '1', 10);

  // Local draft state: giá nhập tay và riêng mục "Lọc nâng cao & Sắp xếp" (chỉ áp dụng khi nhấn Áp dụng)
  const [inputMinPrice, setInputMinPrice] = useState(minPrice);
  const [inputMaxPrice, setInputMaxPrice] = useState(maxPrice);
  const [draftInStockOnly, setDraftInStockOnly] = useState(inStockOnly);
  const [draftOnSaleOnly, setDraftOnSaleOnly] = useState(onSaleOnly);
  const [draftSortBy, setDraftSortBy] = useState(sortBy);

  useEffect(() => {
    setInputMinPrice(minPrice);
    setInputMaxPrice(maxPrice);
    setDraftInStockOnly(inStockOnly);
    setDraftOnSaleOnly(onSaleOnly);
    setDraftSortBy(sortBy);
  }, [minPrice, maxPrice, inStockOnly, onSaleOnly, sortBy]);

  const { products, isLoading, isFetching, isError, refetch, meta } = useProducts({
    q,
    category,
    createdAfter,
    minPrice,
    maxPrice,
    inStockOnly,
    onSaleOnly,
    sortBy,
    page,
    limit: ITEMS_PER_PAGE,
  });

  // Phân tích các cụm từ HOẶC ngăn cách bằng dấu "," để hiển thị trực quan
  const orSearchTerms = useMemo(() => parseOrSearchTerms(q), [q]);
  const hasOrSearchTerms = orSearchTerms.length > 1;

  // Fetch all categories for filter sidebar
  const { categories, isLoading: isLoadingCategories } = useCategories({ itemPerPage: 100 });
  const visibleCategories = categories.slice(0, INITIAL_VISIBLE_CATEGORIES);
  const extraCategories = categories.slice(INITIAL_VISIBLE_CATEGORIES);

  useEffect(() => {
    if (
      category &&
      categories.slice(INITIAL_VISIBLE_CATEGORIES).some((c) => c.slug === category)
    ) {
      setShowAllCategories(true);
    }
  }, [category, categories]);

  // Get the active category name
  const activeCategoryName = category
    ? categories.find((c) => c.slug === category)?.name || category
    : '';

  // Cuộn mượt đúng tới đầu vùng sản phẩm + bộ lọc (ngay dưới header cố định, không nhảy lên đầu trang hay tụt xuống footer)
  const scrollToProductGrid = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    requestAnimationFrame(() => {
      const targetEl = catalogContentRef.current;
      if (!targetEl) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const headerEl = document.querySelector('header');
      const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : 146;
      const targetTop = Math.max(
        0,
        targetEl.getBoundingClientRect().top + window.scrollY - headerHeight - 16,
      );
      window.scrollTo({ top: targetTop, behavior: 'smooth' });
    });
  }, []);

  // ── Handlers ──
  const updateParams = useCallback(
    (updates) => {
      const newParams = new URLSearchParams(searchParams);
      Object.entries(updates).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          newParams.set(key, String(value));
        } else {
          newParams.delete(key);
        }
      });
      // Reset to page 1 when filters change (unless the update is a page change itself)
      if (!('page' in updates)) {
        newParams.delete('page');
      }
      setSearchParams(newParams, { preventScrollReset: true });
      scrollToProductGrid();
    },
    [searchParams, setSearchParams, scrollToProductGrid],
  );

  // Loại sản phẩm: chọn là tìm ngay
  const handleCategoryChange = (slug) => {
    updateParams({ category: slug || '' });
    setMobileFilterOpen(false);
  };

  // Khoảng giá nhập tay: áp dụng ngay khi nhấn Áp dụng giá / Enter
  const handleApplyPrice = (e) => {
    if (e) e.preventDefault();
    let min = inputMinPrice !== '' ? Math.max(0, parseInt(inputMinPrice, 10)) : '';
    let max = inputMaxPrice !== '' ? Math.max(0, parseInt(inputMaxPrice, 10)) : '';
    if (Number.isNaN(min)) min = '';
    if (Number.isNaN(max)) max = '';
    if (min !== '' && max !== '' && min > max) {
      [min, max] = [max, min];
    }
    updateParams({ minPrice: min, maxPrice: max });
    setMobileFilterOpen(false);
  };

  // Mức giá chọn nhanh: nhấn là tìm ngay (nhấn lại mức đang chọn để bỏ chọn)
  const handlePresetPrice = (min, max) => {
    const minStr = min ? String(min) : '';
    const maxStr = max ? String(max) : '';
    const isSame = String(minPrice) === minStr && String(maxPrice) === maxStr;
    const nextMin = isSame ? '' : minStr;
    const nextMax = isSame ? '' : maxStr;
    setInputMinPrice(nextMin);
    setInputMaxPrice(nextMax);
    updateParams({ minPrice: nextMin, maxPrice: nextMax });
    setMobileFilterOpen(false);
  };

  // Riêng mục "Lọc nâng cao & Sắp xếp": chỉ áp dụng khi nhấn nút Áp dụng
  const handleApplyAdvancedFilters = () => {
    updateParams({
      inStockOnly: draftInStockOnly ? 'true' : '',
      onSaleOnly: draftOnSaleOnly ? 'true' : '',
      sortBy: draftSortBy === 'newest' ? '' : draftSortBy,
    });
    setMobileFilterOpen(false);
  };

  const handlePageChange = (newPage) => {
    updateParams({ page: newPage > 1 ? String(newPage) : '' });
  };

  const handleResetFilters = () => {
    setInputMinPrice('');
    setInputMaxPrice('');
    setDraftInStockOnly(false);
    setDraftOnSaleOnly(false);
    setDraftSortBy('newest');
    setSearchParams({}, { preventScrollReset: true });
    setMobileFilterOpen(false);
    if (sidebarScrollRef.current) {
      sidebarScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    scrollToProductGrid();
  };

  const hasActiveFilters = Boolean(
    q || category || minPrice || maxPrice || inStockOnly || onSaleOnly || sortBy !== 'newest',
  );

  const hasDraftAdvancedFilters = Boolean(
    draftInStockOnly || draftOnSaleOnly || draftSortBy !== 'newest',
  );

  const hasPendingAdvancedChanges =
    draftInStockOnly !== inStockOnly ||
    draftOnSaleOnly !== onSaleOnly ||
    draftSortBy !== sortBy;

  // Lock body scroll when mobile filter is open
  useEffect(() => {
    if (mobileFilterOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileFilterOpen]);

  const formatVND = (amount) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);

  const filterPanelProps = {
    category,
    isLoadingCategories,
    visibleCategories,
    extraCategories,
    showAllCategories,
    onToggleShowAllCategories: () => setShowAllCategories((prev) => !prev),
    onCategoryChange: handleCategoryChange,
    inputMinPrice,
    inputMaxPrice,
    onInputMinPriceChange: setInputMinPrice,
    onInputMaxPriceChange: setInputMaxPrice,
    onApplyPrice: handleApplyPrice,
    minPrice,
    maxPrice,
    onPresetPrice: handlePresetPrice,
    inStockOnly: draftInStockOnly,
    onInStockChange: setDraftInStockOnly,
    onSaleOnly: draftOnSaleOnly,
    onSaleChange: setDraftOnSaleOnly,
    sortBy: draftSortBy,
    onSortByChange: setDraftSortBy,
    onApplyAdvancedFilters: handleApplyAdvancedFilters,
    hasPendingAdvancedChanges,
    hasActiveFilters: hasActiveFilters || hasDraftAdvancedFilters,
    onResetFilters: handleResetFilters,
  };

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-1.5 text-sm text-light-muted dark:text-dark-muted mb-6 overflow-x-auto">
          <Link to="/" className="hover:text-primary transition-colors whitespace-nowrap">
            Trang chủ
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          {category ? (
            <>
              <Link to="/products" className="hover:text-primary transition-colors whitespace-nowrap">
                Sản phẩm
              </Link>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <span className="text-light-text dark:text-dark-text font-medium truncate">
                {activeCategoryName}
              </span>
            </>
          ) : (
            <span className="text-light-text dark:text-dark-text font-medium">Sản phẩm</span>
          )}
        </nav>

        {/* Page Header */}
        <div
          ref={productGridRef}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4"
        >
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-light-text dark:text-dark-text">
              {q ? `Kết quả cho "${q}"` : activeCategoryName || 'Tất cả sản phẩm'}
            </h1>
            <p className="text-sm text-light-muted dark:text-dark-muted mt-1">
              {isLoading ? (
                'Đang tải...'
              ) : (
                <>
                  Hiển thị {products.length} / {meta.totalItems} sản phẩm
                </>
              )}
            </p>
            {hasOrSearchTerms && (
              <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-light-muted dark:text-dark-muted font-medium">
                  Tìm nhiều từ khóa:
                </span>
                {orSearchTerms.map((term, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1.5">
                    {idx > 0 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                        HOẶC
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-dark-card border border-light-border dark:border-dark-border font-semibold text-light-text dark:text-dark-text">
                      {term}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Mobile filter button */}
          <button
            onClick={() => setMobileFilterOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 px-4 py-2.5 card-surface rounded-xl text-sm font-medium text-light-text dark:text-dark-text hover:border-primary transition-colors self-start"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Bộ lọc
            {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-primary" />}
          </button>
        </div>

        {/* Active Filters Badges */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <span className="text-xs text-light-muted dark:text-dark-muted font-medium">
              Đang lọc:
            </span>
            {category && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary">
                Loại sản phẩm: {activeCategoryName}
                <button
                  type="button"
                  onClick={() => updateParams({ category: '' })}
                  className="hover:opacity-75"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {(minPrice || maxPrice) && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                Giá: {minPrice ? formatVND(Number(minPrice)) : '0đ'} -{' '}
                {maxPrice ? formatVND(Number(maxPrice)) : 'Vô cực'}
                <button
                  type="button"
                  onClick={() => updateParams({ minPrice: '', maxPrice: '' })}
                  className="hover:opacity-75"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {q && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-blue-500/10 text-blue-700 dark:text-blue-300">
                Từ khóa: &quot;{q}&quot;
                <button
                  type="button"
                  aria-label="Xóa từ khóa"
                  onClick={() => updateParams({ q: '' })}
                  className="hover:opacity-75"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {inStockOnly && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-teal-500/10 text-teal-700 dark:text-teal-300">
                Chỉ còn hàng
                <button
                  type="button"
                  aria-label="Bỏ lọc còn hàng"
                  onClick={() => updateParams({ inStockOnly: '' })}
                  className="hover:opacity-75"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {onSaleOnly && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300">
                Đang trong đợt KM năm
                <button
                  type="button"
                  aria-label="Bỏ lọc khuyến mãi"
                  onClick={() => updateParams({ onSaleOnly: '' })}
                  className="hover:opacity-75"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {sortBy !== 'newest' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                Sắp xếp:{' '}
                {sortBy === 'price_asc'
                  ? 'Giá tăng dần'
                  : sortBy === 'price_desc'
                    ? 'Giá giảm dần'
                    : 'Bán chạy nhất'}
                <button
                  type="button"
                  aria-label="Bỏ sắp xếp"
                  onClick={() => updateParams({ sortBy: '' })}
                  className="hover:opacity-75"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <button
              onClick={handleResetFilters}
              className="text-xs text-light-muted hover:text-primary transition-colors underline ml-1"
            >
              Xóa tất cả
            </button>
          </div>
        )}

        {/* Main Layout */}
        <div ref={catalogContentRef} className="flex gap-8">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:block w-64 shrink-0">
            <div
              ref={sidebarScrollRef}
              className="sticky top-40 max-h-[calc(100vh-11rem)] overflow-y-auto scroll-pb-6 card-surface rounded-2xl p-5 border border-light-border dark:border-dark-border"
            >
              <h3 className="text-sm font-bold uppercase tracking-widest text-light-text dark:text-dark-text mb-4 font-sans flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-primary" />
                Bộ lọc
              </h3>
              <ProductSearchFilterPanel {...filterPanelProps} />
            </div>
          </aside>

          {/* Product Grid Area */}
          <div className="flex-1 min-w-0">
            {isError ? (
              <div className="card-surface rounded-2xl p-8 border border-rose-200 dark:border-rose-900 text-center space-y-3">
                <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                  Không thể tải danh sách sản phẩm. Vui lòng thử lại.
                </p>
                <button
                  type="button"
                  onClick={() => refetch?.()}
                  className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-dark transition cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <ProductGrid
                products={products}
                isLoading={isLoading}
                isFetching={isFetching}
                skeletonCount={ITEMS_PER_PAGE}
                gridClassName="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 lg:gap-5"
                emptyIcon={Search}
                emptyTitle="Không tìm thấy sản phẩm"
                emptyDescription="Thử thay đổi bộ lọc khoảng giá hoặc loại sản phẩm tìm kiếm"
                emptyActionText={hasActiveFilters ? 'Xóa tất cả bộ lọc' : undefined}
                onEmptyAction={hasActiveFilters ? handleResetFilters : undefined}
                pagination={{
                  currentPage: page,
                  totalPages: meta.totalPages,
                  totalItems: meta.totalItems,
                  itemsPerPage: ITEMS_PER_PAGE,
                  onPageChange: handlePageChange,
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileFilterOpen(false)}
          />
          <div className="absolute right-0 top-0 bottom-0 w-80 max-w-[85vw] bg-white dark:bg-dark-card shadow-2xl flex flex-col animate-slide-in">
            <div className="flex items-center justify-between p-5 border-b border-light-border dark:border-dark-border">
              <h2 className="text-lg font-bold text-light-text dark:text-dark-text font-sans">
                Bộ lọc
              </h2>
              <button
                onClick={() => setMobileFilterOpen(false)}
                className="p-2 text-light-muted hover:text-light-text dark:text-dark-muted dark:hover:text-dark-text transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <ProductSearchFilterPanel {...filterPanelProps} />
            </div>
          </div>
        </div>
      )}

      {/* Slide-in animation */}
      <style>{`
        @keyframes slideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
        .animate-slide-in {
          animation: slideIn 0.25s ease-out;
        }
      `}</style>
    </div>
  );
}
