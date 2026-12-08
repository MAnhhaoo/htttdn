import { useState } from 'react';
import { Edit, Trash2, Package, PackagePlus, Lock, Unlock } from 'lucide-react';
import { Modal, Button, Badge } from '../../components/ui';
import { formatCurrency } from '../../utils/formatHelpers';

function ColorGalleryHeader({ color }) {
  const images = Array.isArray(color.imageUrls) ? color.imageUrls.filter(Boolean) : [];
  const [selectedIdx, setSelectedIdx] = useState(0);
  const safeIdx = selectedIdx < images.length ? selectedIdx : 0;
  const activeUrl = images[safeIdx] || '';

  return (
    <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-2.5">
      <div className="flex items-center gap-3">
        {activeUrl ? (
          <img
            src={activeUrl}
            alt={`${color.color} - ảnh ${safeIdx + 1}`}
            className="w-16 h-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
          />
        ) : (
          <div className="w-16 h-16 bg-slate-200 dark:bg-slate-800 rounded-lg flex items-center justify-center text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
            Chưa có ảnh
          </div>
        )}
        <div className="min-w-0">
          <h4 className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
            {color.color}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {color.variants?.length || 0} biến thể kích cỡ
            {images.length > 0 ? ` • ${images.length} ảnh` : ''}
          </p>
        </div>
      </div>

      {images.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {images.map((url, idx) => (
            <button
              key={`${url}-${idx}`}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              aria-label={`Xem ảnh ${idx + 1} của màu ${color.color}`}
              aria-pressed={idx === safeIdx}
              className={`w-11 h-11 rounded-lg overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                idx === safeIdx
                  ? 'border-indigo-600 dark:border-indigo-400 ring-2 ring-indigo-500/20'
                  : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
              }`}
            >
              <img
                src={url}
                alt={`${color.color} - ảnh nhỏ ${idx + 1}`}
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProductDetailModal({
  isOpen,
  onClose,
  product,
  onEdit,
  onDelete,
  onStock,
  onToggleStatus,
  inline = false,
}) {
  if (!inline && (!isOpen || !product)) return null;
  if (inline && !product) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm py-24 px-6 flex flex-col items-center justify-center text-center text-slate-400">
        <Package className="w-10 h-10 mb-2 opacity-30" />
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Chọn một sản phẩm ở danh sách bên trái để xem chi tiết
        </p>
      </div>
    );
  }

  const isActive = product.status === 'active';

  const detailBody = (
    <div className="space-y-5">
      <section className="bg-slate-50 dark:bg-slate-900/50 p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex justify-between items-start gap-3 mb-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
              {product.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono truncate">
              Mã SP: #{product.id?.slice(0, 8)}
            </p>
          </div>
          <Badge variant={isActive ? 'success' : 'error'}>
            {isActive ? 'Đang bán' : 'Đã khóa'}
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider mb-0.5">
              Loại sản phẩm
            </p>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              {product.categoryName || product.category?.name || 'Chưa phân loại'}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider mb-0.5">
              Tổng tồn kho
            </p>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {product.totalStock || 0} sản phẩm
            </p>
          </div>
        </div>

        <div className="mt-3">
          <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider mb-1">
            Mô tả sản phẩm
          </p>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 transition-colors p-3 rounded-lg border border-slate-200 dark:border-slate-800 leading-relaxed whitespace-pre-wrap">
            {product.description || 'Chưa có mô tả chi tiết cho sản phẩm này.'}
          </p>
        </div>
      </section>

      <section>
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3 pb-2 border-b border-slate-200 dark:border-slate-800">
          Phân loại Màu sắc &amp; Biến thể ({product.colors?.length || 0} màu)
        </h3>

        {!product.colors || product.colors.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 italic">
            Chưa thiết lập màu sắc hoặc kích cỡ cho sản phẩm này.
          </p>
        ) : (
          <div className="space-y-3">
            {product.colors.map((color) => (
              <div
                key={color.id}
                className="bg-white dark:bg-slate-900 transition-colors border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs"
              >
                <ColorGalleryHeader color={color} />

                <div className="p-3">
                  {!color.variants || color.variants.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Chưa có kích cỡ nào cho màu này.
                    </p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="pb-2 font-medium">Kích cỡ</th>
                          <th className="pb-2 font-medium">Giá bán</th>
                          <th className="pb-2 font-medium text-right">Tồn kho</th>
                        </tr>
                      </thead>
                      <tbody>
                        {color.variants.map((variant) => (
                          <tr
                            key={variant.id}
                            className="border-b border-slate-50 dark:border-slate-800/60 last:border-0"
                          >
                            <td className="py-2 font-medium text-slate-800 dark:text-slate-100">
                              {variant.size}
                            </td>
                            <td className="py-2 text-slate-600 dark:text-slate-400">
                              {formatCurrency(variant.price)}
                            </td>
                            <td className="py-2 text-right">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  variant.stock > 10
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                                    : variant.stock > 0
                                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                                }`}
                              >
                                {variant.stock > 0 ? `Còn ${variant.stock}` : 'Hết hàng'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  if (inline) {
    return (
      <div className="bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50/70 dark:bg-slate-900">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Chi tiết sản phẩm
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {onStock && (
              <Button variant="outline" size="sm" icon={PackagePlus} onClick={() => onStock(product)}>
                Nhập kho
              </Button>
            )}
            {onEdit && (
              <Button
                variant="primary"
                size="sm"
                icon={Edit}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => onEdit(product)}
              >
                Sửa
              </Button>
            )}
            {onToggleStatus && (
              <Button
                variant="ghost"
                size="sm"
                icon={isActive ? Lock : Unlock}
                className={
                  isActive
                    ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                    : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }
                title={isActive ? 'Khóa sản phẩm' : 'Mở khóa sản phẩm'}
                aria-label={isActive ? 'Khóa sản phẩm' : 'Mở khóa sản phẩm'}
                onClick={() => onToggleStatus(product)}
              />
            )}
            {onDelete && (
              <Button
                variant="ghost"
                size="sm"
                icon={Trash2}
                className="text-rose-500 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                title="Xóa sản phẩm"
                aria-label="Xóa sản phẩm"
                onClick={() => onDelete(product)}
              />
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{detailBody}</div>
      </div>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Chi tiết Sản phẩm"
      maxWidth="max-w-4xl"
      footer={
        <div className="flex items-center justify-between gap-2 w-full">
          <div>
            {onDelete && (
              <Button
                variant="outline"
                icon={Trash2}
                className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/30"
                onClick={() => onDelete(product)}
              >
                Xóa sản phẩm
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Đóng
            </Button>
            {onEdit && (
              <Button
                variant="primary"
                icon={Edit}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={() => onEdit(product)}
              >
                Chỉnh sửa
              </Button>
            )}
          </div>
        </div>
      }
    >
      {detailBody}
    </Modal>
  );
}
