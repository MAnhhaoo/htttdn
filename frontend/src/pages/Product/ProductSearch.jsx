import { useState, useRef, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { SlidersHorizontal, X, ChevronRight, ChevronDown, RotateCcw, Search } from 'lucide-react';
import { useProducts } from '../../hooks/useProducts';
import { useCategories } from '../../hooks/useCategories';
import ProductGrid from '../../components/product/ProductGrid/ProductGrid';

const ITEMS_PER_PAGE = 12;
const INITIAL_VISIBLE_CATEGORIES = 5;

const PRICE_PRESETS = [
  { label: 'Dưới 200.000đ', min: '', max: 200000 },
  { label: '200.000đ - 500.000đ', min: 200000, max: 500000 },
  { label: '500.000đ - 1.000.000đ', min: 500000, max: 1000000 },
  { label: 'Trên 1.000.000đ', min: 1000000, max: '' },
];

export default function ProductSearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const productGridRef = useRef(null);

  // Read URL params
  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const createdAfter = searchParams.get('createdAfter') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const page = parseInt(searchParams.get('page') || '1', 10);

  // Local price input state for smooth typing before applying
  const [inputMinPrice, setInputMinPrice] = useState(minPrice);
  const [inputMaxPrice, setInputMaxPrice] = useState(maxPrice);

  useEffect(() => {
    setInputMinPrice(minPrice);
    setInputMaxPrice(maxPrice);
  }, [minPrice, maxPrice]);

  const { products, isLoading, isFetching, isError, refetch, meta } = useProducts({
    q,
    category,
    createdAfter,
    minPrice,
    maxPrice,
    page,
    limit: ITEMS_PER_PAGE,
  });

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
    ? categories.find(c => c.slug === category)?.name || category
    : '';

  // ── Handlers ──
  const updateParams = useCallback((updates) => {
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
    setSearchParams(newParams);
  }, [searchParams, setSearchParams]);

  const handleCategoryChange = (slug) => {
    updateParams({ category: slug || '' });
    setMobileFilterOpen(false);
  };

  const handleApplyPrice = (e) => {
    if (e) e.preventDefault();
    const min = inputMinPrice ? Math.max(0, parseInt(inputMinPrice, 10)) : '';
    const max = inputMaxPrice ? Math.max(0, parseInt(inputMaxPrice, 10)) : '';
    updateParams({
      minPrice: min,
      maxPrice: max,
    });
    setMobileFilterOpen(false);
  };

  const handlePresetPrice = (min, max) => {
    setInputMinPrice(min ? String(min) : '');
    setInputMaxPrice(max ? String(max) : '');
    updateParams({
      minPrice: min ? String(min) : '',
      maxPrice: max ? String(max) : '',
    });
    setMobileFilterOpen(false);
  };

  const handlePageChange = (newPage) => {
    updateParams({ page: newPage > 1 ? String(newPage) : '' });
    // Scroll to product grid
    setTimeout(() => {
      productGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleResetFilters = () => {
    setInputMinPrice('');
    setInputMaxPrice('');
    setSearchParams({});
    setMobileFilterOpen(false);
  };

  const hasActiveFilters = Boolean(q || category || minPrice || maxPrice);

  // Lock body scroll when mobile filter is open
  useEffect(() => {
    if (mobileFilterOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileFilterOpen]);

  // Format currency
  const formatVND = (amount) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
  };

  // ── Filter Sidebar Content (shared desktop/mobile; rendered as element to avoid remounting & losing focus) ──
  const filterContent = (
    <div className="space-y-6">
      {/* Section: Categories */}
      <div>
        <h4 className="text-xs font-bold uppercase tracking-widest text-light-muted dark:text-dark-muted mb-3 font-sans">
          Danh mục
        </h4>
        <div className="space-y-1">
          <label className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer hover:bg-light-surface dark:hover:bg-dark-surface transition-colors">
            <input
              type="radio"
              name="category"
              checked={!category}
              onChange={() => handleCategoryChange('')}
              className="w-4 h-4 text-primary accent-primary"
            />
            <span className={`text-sm ${!category ? 'font-semibold text-primary' : 'text-light-text dark:text-dark-text'}`}>
              Tất cả danh mục
            </span>
          </label>
          {isLoadingCategories ? (
            <div className="space-y-2 px-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-4 bg-light-surface dark:bg-dark-surface rounded animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {visibleCategories.map((cat) => (
                <label
                  key={cat.id}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer hover:bg-light-surface dark:hover:bg-dark-surface transition-colors"
                >
                  <input
                    type="radio"
                    name="category"
                    checked={category === cat.slug}
                    onChange={() => handleCategoryChange(cat.slug)}
                    className="w-4 h-4 shrink-0 text-primary accent-primary"
                  />
                  <span
                    className={`text-sm leading-snug break-words ${
                      category === cat.slug
                        ? 'font-semibold text-primary'
                        : 'text-light-text dark:text-dark-text'
                    }`}
                  >
                    {cat.name}
                  </span>
                </label>
              ))}

              {extraCategories.length > 0 && (
                <>
                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      showAllCategories
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                    }`}
                  >
                    <div className="overflow-hidden space-y-1">
                      {extraCategories.map((cat) => (
                        <label
                          key={cat.id}
                          className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer hover:bg-light-surface dark:hover:bg-dark-surface transition-colors"
                        >
                          <input
                            type="radio"
                            name="category"
                            checked={category === cat.slug}
                            onChange={() => handleCategoryChange(cat.slug)}
                            className="w-4 h-4 shrink-0 text-primary accent-primary"
                          />
                          <span
                            className={`text-sm leading-snug break-words ${
                              category === cat.slug
                                ? 'font-semibold text-primary'
                                : 'text-light-text dark:text-dark-text'
                            }`}
                          >
                            {cat.name}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAllCategories((prev) => !prev)}
                    aria-expanded={showAllCategories}
                    className="mt-1.5 w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                  >
                    <span>
                      {showAllCategories ? 'Thu gọn' : `Xem thêm (${extraCategories.length})`}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-300 ease-out ${
                        showAllCategories ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Divider */}
      <div className="h-px bg-light-border dark:bg-dark-border" />

      {/* Section: Price Range Filter */}
      <div>
        <h4 className="text-xs font-bold uppercase tracking-widest text-light-muted dark:text-dark-muted mb-3 font-sans">
          Khoảng giá (VNĐ)
        </h4>

        {/* Inputs */}
        <form onSubmit={handleApplyPrice} className="space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              step="10000"
              placeholder="Từ đ"
              value={inputMinPrice}
              onChange={(e) => setInputMinPrice(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-light-border dark:border-dark-border bg-white dark:bg-dark-surface text-light-text dark:text-dark-text focus:outline-none focus:border-primary"
            />
            <span className="text-light-muted dark:text-dark-muted text-xs">-</span>
            <input
              type="number"
              min="0"
              step="10000"
              placeholder="Đến đ"
              value={inputMaxPrice}
              onChange={(e) => setInputMaxPrice(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-light-border dark:border-dark-border bg-white dark:bg-dark-surface text-light-text dark:text-dark-text focus:outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            className="w-full py-1.5 px-3 bg-primary hover:bg-primary-dark text-white text-xs font-semibold rounded-lg transition-colors shadow-sm"
          >
            Áp dụng giá
          </button>
        </form>

        {/* Quick presets */}
        <div className="mt-3 space-y-1.5">
          {PRICE_PRESETS.map((preset, idx) => {
            const isSelected = 
              String(preset.min) === String(minPrice) && 
              String(preset.max) === String(maxPrice);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handlePresetPrice(preset.min, preset.max)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                  isSelected
                    ? 'bg-primary/10 text-primary font-semibold'
                    : 'text-light-muted dark:text-dark-muted hover:bg-light-surface dark:hover:bg-dark-surface hover:text-light-text dark:hover:text-dark-text'
                }`}
              >
                <span>{preset.label}</span>
                {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Divider */}
      <div className="h-px bg-light-border dark:bg-dark-border" />

      {/* Info: Sorting */}
      <div>
        <h4 className="text-xs font-bold uppercase tracking-widest text-light-muted dark:text-dark-muted mb-2 font-sans">
          Sắp xếp
        </h4>
        <p className="text-sm text-light-muted dark:text-dark-muted">
          Mới nhất trước
        </p>
      </div>

      {/* Reset */}
      {hasActiveFilters && (
        <>
          <div className="h-px bg-light-border dark:bg-dark-border" />
          <button
            onClick={handleResetFilters}
            className="flex items-center gap-2 text-sm font-medium text-primary hover:text-primary-dark transition-colors w-full"
          >
            <RotateCcw className="w-4 h-4" />
            Xóa tất cả bộ lọc
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">

        {/* ── Breadcrumb ── */}
        <nav className="flex items-center gap-1.5 text-sm text-light-muted dark:text-dark-muted mb-6 overflow-x-auto">
          <Link to="/" className="hover:text-primary transition-colors whitespace-nowrap">Trang chủ</Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          {category ? (
            <>
              <Link to="/products" className="hover:text-primary transition-colors whitespace-nowrap">Sản phẩm</Link>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <span className="text-light-text dark:text-dark-text font-medium truncate">{activeCategoryName}</span>
            </>
          ) : (
            <span className="text-light-text dark:text-dark-text font-medium">Sản phẩm</span>
          )}
        </nav>

        {/* ── Page Header ── */}
        <div ref={productGridRef} className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-light-text dark:text-dark-text">
              {q ? `Kết quả cho "${q}"` : activeCategoryName || 'Tất cả sản phẩm'}
            </h1>
            <p className="text-sm text-light-muted dark:text-dark-muted mt-1">
              {isLoading ? (
                'Đang tải...'
              ) : (
                <>Hiển thị {products.length} / {meta.totalItems} sản phẩm</>
              )}
            </p>
          </div>

          {/* Mobile filter button */}
          <button
            onClick={() => setMobileFilterOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 px-4 py-2.5 card-surface rounded-xl text-sm font-medium text-light-text dark:text-dark-text hover:border-primary transition-colors self-start"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Bộ lọc
            {hasActiveFilters && (
              <span className="w-2 h-2 rounded-full bg-primary" />
            )}
          </button>
        </div>

        {/* ── Active Filters Badges ── */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <span className="text-xs text-light-muted dark:text-dark-muted font-medium">Đang lọc:</span>
            {category && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary">
                Danh mục: {activeCategoryName}
                <button onClick={() => handleCategoryChange('')} className="hover:opacity-75">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {(minPrice || maxPrice) && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                Giá: {minPrice ? formatVND(Number(minPrice)) : '0đ'} - {maxPrice ? formatVND(Number(maxPrice)) : 'Vô cực'}
                <button onClick={() => handlePresetPrice('', '')} className="hover:opacity-75">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {q && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-blue-500/10 text-blue-700 dark:text-blue-300">
                Từ khóa: "{q}"
                <button onClick={() => updateParams({ q: '' })} className="hover:opacity-75">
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

        {/* ── Main Layout ── */}
        <div className="flex gap-8">

          {/* Desktop Sidebar */}
          <aside className="hidden lg:block w-64 shrink-0">
            <div className="sticky top-24 card-surface rounded-2xl p-5 border border-light-border dark:border-dark-border">
              <h3 className="text-sm font-bold uppercase tracking-widest text-light-text dark:text-dark-text mb-4 font-sans flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-primary" />
                Bộ lọc
              </h3>
              {filterContent}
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
                emptyDescription="Thử thay đổi bộ lọc khoảng giá hoặc danh mục tìm kiếm"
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

      {/* ── Mobile Filter Drawer ── */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileFilterOpen(false)}
          />
          {/* Drawer */}
          <div className="absolute right-0 top-0 bottom-0 w-80 max-w-[85vw] bg-white dark:bg-dark-card shadow-2xl flex flex-col animate-slide-in">
            <div className="flex items-center justify-between p-5 border-b border-light-border dark:border-dark-border">
              <h2 className="text-lg font-bold text-light-text dark:text-dark-text font-sans">Bộ lọc</h2>
              <button
                onClick={() => setMobileFilterOpen(false)}
                className="p-2 text-light-muted hover:text-light-text dark:text-dark-muted dark:hover:text-dark-text transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {filterContent}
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
