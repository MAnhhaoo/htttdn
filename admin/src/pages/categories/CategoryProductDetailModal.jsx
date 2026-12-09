import { useState, useEffect } from 'react';
import {
  Package,
  Store,
  Tag,
  Layers,
  Lock,
  Unlock,
  Loader2,
  ShoppingBag,
  Mail,
  Phone,
  Calendar,
} from 'lucide-react';
import { productsApi } from '../../api';
import { Modal, Badge, Button } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/formatHelpers';

const PRODUCT_STATUS_META = {
  active: { label: 'Đang mở bán', variant: 'success' },
  inactive: { label: 'Đã khóa bán', variant: 'error' },
  draft: { label: 'Bản nháp', variant: 'warning' },
};

export default function CategoryProductDetailModal({
  isOpen,
  onClose,
  product,
  toggling,
  onToggleStatus,
}) {
  const [detailState, setDetailState] = useState({ id: null, data: null });
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);

  const productId = isOpen ? product?.id || null : null;
  const loading = Boolean(productId && detailState.id !== productId);
  const fullProduct = detailState.id === productId && detailState.data ? detailState.data : product;

  useEffect(() => {
    if (!productId) return undefined;
    let active = true;
    productsApi
      .getAdminProductById(productId)
      .then((res) => {
        if (!active) return;
        const data = res?.data?.data !== undefined ? res.data.data : (res?.data ?? res);
        setDetailState({ id: productId, data });
        setSelectedColorIdx(0);
      })
      .catch(() => {
        if (active) setDetailState({ id: productId, data: null });
      });
    return () => {
      active = false;
    };
  }, [productId, product?.status]);

  if (!isOpen || !fullProduct) return null;

  const statusKey = fullProduct.status || 'active';
  const statusMeta = PRODUCT_STATUS_META[statusKey] || PRODUCT_STATUS_META.active;
  const isActive = statusKey === 'active';

  const colors = fullProduct.colors || [];
  const activeColor = colors[selectedColorIdx] || colors[0] || null;
  const previewImages = activeColor?.imageUrls?.length
    ? activeColor.imageUrls
    : fullProduct.thumbnail
      ? [fullProduct.thumbnail]
      : [];

  const allVariants = colors.flatMap((c) =>
    (c.variants || []).map((v) => ({
      ...v,
      colorName: c.color,
    })),
  );

  const minPrice = fullProduct.minPrice ?? 0;
  const maxPrice = fullProduct.maxPrice ?? minPrice;
  const totalStock =
    fullProduct.totalStock ??
    allVariants.reduce((sum, v) => sum + Number(v.stock || 0), 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !toggling && onClose()}
      title="Chi tiết Sản phẩm"
      maxWidth="max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={toggling}>
            Đóng
          </Button>
          <Button
            variant={isActive ? 'danger' : 'primary'}
            icon={toggling ? Loader2 : isActive ? Lock : Unlock}
            disabled={toggling}
            className={toggling ? '[&_svg]:animate-spin' : ''}
            onClick={() => onToggleStatus(fullProduct)}
          >
            {toggling
              ? 'Đang cập nhật...'
              : isActive
                ? 'Khóa bán sản phẩm'
                : 'Mở bán sản phẩm'}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Top Hero: Image + Core Meta */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="sm:w-44 shrink-0 space-y-2">
            <div className="aspect-square rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
              {previewImages[0] ? (
                <img
                  src={previewImages[0]}
                  alt={fullProduct.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Package className="w-10 h-10 text-slate-400" />
              )}
            </div>
            {colors.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {colors.map((c, idx) => (
                  <button
                    key={c.id || idx}
                    type="button"
                    onClick={() => setSelectedColorIdx(idx)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition cursor-pointer ${
                      idx === selectedColorIdx
                        ? 'bg-[#1A3A2C] text-white border-[#1A3A2C] dark:bg-[#2A5C4A]'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {c.color}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                {fullProduct.category?.name && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-medium">
                    <Tag className="w-3 h-3" />
                    {fullProduct.category.name}
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5 leading-snug">
                {fullProduct.name}
              </h3>
              {fullProduct.slug && (
                <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                  /{fullProduct.slug}
                </p>
              )}
            </div>

            {/* 3 KPIs */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[10px] text-slate-400 font-semibold uppercase">Giá bán</div>
                <div className="font-bold text-[#1A3A2C] dark:text-[#DEC47E] mt-0.5">
                  {minPrice === maxPrice
                    ? formatCurrency(minPrice)
                    : `${formatCurrency(minPrice)} – ${formatCurrency(maxPrice)}`}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[10px] text-slate-400 font-semibold uppercase flex items-center gap-1">
                  <Layers className="w-3 h-3" /> Tồn kho
                </div>
                <div
                  className={`font-bold mt-0.5 ${
                    totalStock > 0
                      ? 'text-slate-800 dark:text-white'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {totalStock} sản phẩm
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[10px] text-slate-400 font-semibold uppercase flex items-center gap-1">
                  <ShoppingBag className="w-3 h-3" /> Đã bán
                </div>
                <div className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {fullProduct.soldCount ?? 0} lượt
                </div>
              </div>
            </div>

            {/* Vendor info */}
            <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#1A3A2C] dark:text-[#DEC47E]" />
                  {fullProduct.vendor?.storeName || fullProduct.vendor?.fullName || 'Hệ thống MIVA'}
                </span>
                {fullProduct.createdAt && (
                  <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> {formatDate(fullProduct.createdAt)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                {fullProduct.vendor?.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3 h-3" /> {fullProduct.vendor.email}
                  </span>
                )}
                {fullProduct.vendor?.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3 h-3" /> {fullProduct.vendor.phone}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Description */}
        {fullProduct.description && (
          <div className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Mô tả sản phẩm
            </p>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line max-h-28 overflow-y-auto custom-scrollbar">
              {fullProduct.description}
            </p>
          </div>
        )}

        {/* Variants Table */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Danh sách màu sắc &amp; biến thể ({allVariants.length})
          </p>
          {loading ? (
            <div className="py-6 text-center text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Đang tải biến thể sản phẩm...
            </div>
          ) : allVariants.length === 0 ? (
            <p className="py-4 text-center text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              Sản phẩm chưa có biến thể nào.
            </p>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-48 overflow-y-auto custom-scrollbar">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-[10px] uppercase text-slate-500 font-semibold sticky top-0">
                  <tr>
                    <th className="px-3 py-2">Màu sắc</th>
                    <th className="px-3 py-2">Kích cỡ</th>
                    <th className="px-3 py-2 text-right">Giá bán</th>
                    <th className="px-3 py-2 text-right">Tồn kho</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {allVariants.map((v) => (
                    <tr key={v.id}>
                      <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                        {v.colorName}
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{v.size}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-800 dark:text-slate-100">
                        {formatCurrency(v.price)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`font-mono font-semibold ${
                            Number(v.stock) > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-500'
                          }`}
                        >
                          {v.stock}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
