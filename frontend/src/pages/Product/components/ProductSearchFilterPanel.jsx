import { ChevronDown, RotateCcw, Check } from 'lucide-react';

const PRICE_PRESETS = [
  { label: 'Dưới 200.000đ', min: '', max: 200000 },
  { label: '200.000đ - 500.000đ', min: 200000, max: 500000 },
  { label: '500.000đ - 1.000.000đ', min: 500000, max: 1000000 },
  { label: 'Trên 1.000.000đ', min: 1000000, max: '' },
];

export default function ProductSearchFilterPanel({
  category,
  isLoadingCategories,
  visibleCategories,
  extraCategories,
  showAllCategories,
  onToggleShowAllCategories,
  onCategoryChange,
  inputMinPrice,
  inputMaxPrice,
  onInputMinPriceChange,
  onInputMaxPriceChange,
  onApplyPrice,
  minPrice,
  maxPrice,
  onPresetPrice,
  inStockOnly,
  onInStockChange,
  onSaleOnly,
  onSaleChange,
  sortBy,
  onSortByChange,
  onApplyAdvancedFilters,
  hasPendingAdvancedChanges,
  hasActiveFilters,
  onResetFilters,
}) {
  return (
    <div className="space-y-6">
      {/* Section: Categories */}
      <div>
        <h4 className="text-xs font-bold uppercase tracking-widest text-light-muted dark:text-dark-muted mb-3 font-sans">
          Loại sản phẩm
        </h4>
        <div className="space-y-1">
          <label className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer hover:bg-light-surface dark:hover:bg-dark-surface transition-colors">
            <input
              type="radio"
              name="category"
              checked={!category}
              onChange={() => onCategoryChange('')}
              className="w-4 h-4 text-primary accent-primary"
            />
            <span
              className={`text-sm ${
                !category ? 'font-semibold text-primary' : 'text-light-text dark:text-dark-text'
              }`}
            >
              Tất cả loại sản phẩm
            </span>
          </label>
          {isLoadingCategories ? (
            <div className="space-y-2 px-3">
              {[...Array(5)].map((_, i) => (
                <div
                  key={i}
                  className="h-4 bg-light-surface dark:bg-dark-surface rounded animate-pulse"
                />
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
                    onChange={() => onCategoryChange(cat.slug)}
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
                            onChange={() => onCategoryChange(cat.slug)}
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
                    onClick={onToggleShowAllCategories}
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
        <form onSubmit={onApplyPrice} className="space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              step="10000"
              placeholder="Từ đ"
              value={inputMinPrice}
              onChange={(e) => onInputMinPriceChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-light-border dark:border-dark-border bg-white dark:bg-dark-surface text-light-text dark:text-dark-text focus:outline-none focus:border-primary"
            />
            <span className="text-light-muted dark:text-dark-muted text-xs">-</span>
            <input
              type="number"
              min="0"
              step="10000"
              placeholder="Đến đ"
              value={inputMaxPrice}
              onChange={(e) => onInputMaxPriceChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-light-border dark:border-dark-border bg-white dark:bg-dark-surface text-light-text dark:text-dark-text focus:outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            className="w-full py-1.5 px-3 bg-primary hover:bg-primary-dark text-white text-xs font-semibold rounded-lg transition-colors shadow-sm cursor-pointer"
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
                onClick={() => onPresetPrice(preset.min, preset.max)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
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

      {/* Advanced Filter & Sorting */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-widest text-light-muted dark:text-dark-muted font-sans">
          Lọc nâng cao &amp; Sắp xếp
        </h4>
        <label className="flex items-center gap-2 text-xs font-medium text-light-text dark:text-dark-text cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => onInStockChange(e.target.checked)}
            className="w-4 h-4 accent-primary"
          />
          Chỉ sản phẩm còn hàng
        </label>
        <label className="flex items-center gap-2 text-xs font-medium text-light-text dark:text-dark-text cursor-pointer">
          <input
            type="checkbox"
            checked={onSaleOnly}
            onChange={(e) => onSaleChange(e.target.checked)}
            className="w-4 h-4 accent-primary"
          />
          Đang trong đợt KM năm
        </label>
        <div>
          <select
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value)}
            className="w-full px-2.5 py-2 text-xs rounded-lg border border-light-border dark:border-dark-border bg-white dark:bg-dark-surface text-light-text dark:text-dark-text outline-none focus:border-primary"
          >
            <option value="newest">Mới nhất trước</option>
            <option value="price_asc">Giá tăng dần</option>
            <option value="price_desc">Giá giảm dần</option>
            <option value="best_selling">Bán chạy nhất</option>
          </select>
        </div>

        {/* Nút Áp dụng riêng cho mục Lọc nâng cao & Sắp xếp */}
        <button
          type="button"
          onClick={onApplyAdvancedFilters}
          className={`w-full py-2 px-3 rounded-xl text-xs font-semibold transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer ${
            hasPendingAdvancedChanges
              ? 'bg-primary hover:bg-primary-dark text-white ring-2 ring-primary/25'
              : 'bg-[#1A3A2C] hover:bg-[#132B21] text-white'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          Áp dụng
        </button>
      </div>

      {/* Reset */}
      {hasActiveFilters && (
        <>
          <div className="h-px bg-light-border dark:bg-dark-border" />
          <button
            type="button"
            onClick={onResetFilters}
            className="flex items-center justify-center gap-2 py-1 text-xs font-medium text-primary hover:text-primary-dark transition-colors w-full cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Xóa tất cả bộ lọc
          </button>
        </>
      )}
    </div>
  );
}
