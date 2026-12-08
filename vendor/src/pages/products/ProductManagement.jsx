import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Trash2,
  AlertTriangle,
  Plus,
  Image,
  Loader2,
  Package,
  Star,
  FileSpreadsheet,
  Upload,
  Download,
} from 'lucide-react';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import { formatCurrency } from '../../utils/formatHelpers';
import { Button, Input, Select, Badge, Modal, useToast, useConfirm } from '../../components/ui';
import { productService, triggerBlobDownload } from '../../services/productService';
import { categoryService } from '../../services/categoryService';
import { useAuth } from '../../contexts/useAuth';
import ProductFormModal from './ProductFormModal';
import ProductDetailModal from './ProductDetailModal';
import StockImportModal from './StockImportModal';
import ReviewManagement from '../reviews/ReviewManagement';

export default function ProductManagement() {
  const { user } = useAuth();
  const { toast } = useToast();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = searchParams.get('tab') === 'reviews' ? 'reviews' : 'products';

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [productToEdit, setProductToEdit] = useState(null);
  const [productToDelete, setProductToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [stockModalProduct, setStockModalProduct] = useState(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const [importErrors, setImportErrors] = useState([]);
  const excelInputRef = useRef(null);

  const fetchData = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (!silent) setLoading(true);
        const [prodRes, catRes] = await Promise.all([
          productService.getVendorProducts({ itemPerPage: 100 }),
          categoryService.getAll(),
        ]);
        setProducts(prodRes?.list || (Array.isArray(prodRes) ? prodRes : []));
        setCategories(catRes?.list || (Array.isArray(catRes) ? catRes : []));
      } catch (error) {
        if (!silent) {
          toast.error(error?.response?.data?.message || 'Không tải được dữ liệu sản phẩm.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      productService.getVendorProducts({ itemPerPage: 100 }),
      categoryService.getAll(),
    ])
      .then(([prodRes, catRes]) => {
        if (!active) return;
        setProducts(prodRes?.list || (Array.isArray(prodRes) ? prodRes : []));
        setCategories(catRes?.list || (Array.isArray(catRes) ? catRes : []));
      })
      .catch((error) => {
        if (active) {
          toast.error(error?.response?.data?.message || 'Không tải được dữ liệu sản phẩm.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  useEffect(() => {
    const refreshProducts = () => fetchData({ silent: true });
    const refreshCategories = () => fetchData({ silent: true });
    window.addEventListener('miva:products', refreshProducts);
    window.addEventListener('miva:categories', refreshCategories);
    return () => {
      window.removeEventListener('miva:products', refreshProducts);
      window.removeEventListener('miva:categories', refreshCategories);
    };
  }, [fetchData]);

  const handleTabChange = (nextTab) => {
    if (nextTab === 'reviews') {
      setSearchParams({ tab: 'reviews' });
    } else {
      setSearchParams({});
    }
  };

  const baseFiltered = products.filter((p) => {
    const matchSearch = (p.name || '').toLowerCase().includes(debouncedSearch.trim().toLowerCase());
    const matchCategory = categoryFilter === 'all' || p.categoryId === categoryFilter;
    const matchStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchSearch && matchCategory && matchStatus;
  });
  const inStockCount = baseFiltered.filter((p) => (p.totalStock || 0) > 0).length;
  const filtered = inStockOnly
    ? baseFiltered.filter((p) => (p.totalStock || 0) > 0)
    : baseFiltered;

  const handleExportProductsExcel = async () => {
    try {
      const blob = await productService.exportProductsExcel();
      triggerBlobDownload(blob, 'MIVA_SanPham_TonKho.xlsx');
      toast.success('Đã xuất file Excel sản phẩm & tồn kho');
    } catch {
      toast.error('Xuất Excel sản phẩm thất bại');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const blob = await productService.downloadStockTemplate();
      triggerBlobDownload(blob, 'MIVA_Mau_NhapKho.xlsx');
      toast.success('Đã tải file mẫu nhập kho Excel (.xlsx)');
    } catch {
      toast.error('Tải mẫu nhập kho thất bại');
    }
  };

  const handleImportExcelFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setImportingExcel(true);
      setImportErrors([]);
      const res = await productService.importStockExcel(file);
      const imported = res?.importedCount ?? 0;
      const errors = Array.isArray(res?.errors) ? res.errors : [];
      const errCount = errors.length;
      if (errCount > 0) {
        setImportErrors(errors);
      }
      if (imported === 0 && errCount > 0) {
        toast.error(`Nhập kho Excel không có dòng nào thành công (${errCount} dòng lỗi).`);
      } else {
        toast.success(
          `Nhập kho Excel xong: ${imported} biến thể (+${res?.totalQuantityAdded ?? 0} SP)${errCount ? `, ${errCount} dòng lỗi` : ''}`,
        );
      }
      await fetchData({ silent: true });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Nhập kho từ Excel thất bại');
    } finally {
      setImportingExcel(false);
    }
  };

  const selectedProduct =
    filtered.find((p) => p.id === selectedProductId) || filtered[0] || null;
  const enrichedSelectedProduct = selectedProduct
    ? {
        ...selectedProduct,
        categoryName: selectedProduct.category?.name,
        vendorName: user?.storeName || user?.fullName || 'Gian hàng của bạn',
      }
    : null;

  const handleAddClick = () => {
    setProductToEdit(null);
    setIsModalOpen(true);
  };

  const handleEditClick = (product) => {
    setProductToEdit(product);
    setIsModalOpen(true);
  };

  const handleToggleStatus = async (product) => {
    const isLocking = product.status === 'active';
    const actionText = isLocking ? 'khóa' : 'mở khóa';
    const nextStatus = isLocking ? 'inactive' : 'active';

    const ok = await confirm(`Bạn có chắc chắn muốn ${actionText} sản phẩm "${product.name}"?`);
    if (!ok) return;
    try {
      await productService.updateProduct(product.id, { status: nextStatus });
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, status: nextStatus } : p)),
      );
      toast.success(`Đã ${actionText} sản phẩm "${product.name}".`);
    } catch (error) {
      toast.error(
        error.response?.data?.message || `Có lỗi xảy ra khi ${actionText} sản phẩm.`,
      );
    }
  };

  const handleSaveProduct = async () => {
    await fetchData({ silent: true });
    setIsModalOpen(false);
  };

  const handleRequestDelete = (product) => {
    setProductToDelete(product);
  };

  const handleConfirmDelete = async () => {
    if (!productToDelete || isDeleting) return;
    const target = productToDelete;
    try {
      setIsDeleting(true);
      await productService.deleteProduct(target.id);
      setProducts((prev) => prev.filter((p) => p.id !== target.id));
      setProductToDelete(null);
      if (selectedProductId === target.id) {
        setSelectedProductId(null);
      }
      toast.success(`Đã xóa và ẩn sản phẩm "${target.name}" khỏi gian hàng.`);
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Có lỗi xảy ra khi xóa sản phẩm. Vui lòng thử lại.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
            Sản phẩm &amp; Đánh giá Khách hàng
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Quản lý danh sách sản phẩm, tồn kho biến thể và theo dõi đánh giá từ người mua
          </p>
        </div>
        {activeTab === 'products' && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleImportExcelFile}
            />
            <Button variant="outline" size="sm" icon={Download} onClick={handleDownloadTemplate}>
              Mẫu nhập kho
            </Button>
            <Button
              variant="outline"
              size="sm"
              icon={Upload}
              disabled={importingExcel}
              onClick={() => excelInputRef.current?.click()}
            >
              {importingExcel ? 'Đang nhập...' : 'Nhập kho Excel'}
            </Button>
            <Button variant="outline" size="sm" icon={FileSpreadsheet} onClick={handleExportProductsExcel}>
              Xuất Excel
            </Button>
            <Button
              className="bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500 text-white"
              icon={Plus}
              onClick={handleAddClick}
            >
              Thêm sản phẩm
            </Button>
          </div>
        )}
      </div>

      {/* 2 Tabs Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleTabChange('products')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'products'
              ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Package className="w-4 h-4" />
          Danh sách Sản phẩm ({products.length})
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('reviews')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'reviews'
              ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Star className="w-4 h-4" />
          Đánh giá Khách hàng
        </button>
      </div>

      {activeTab === 'products' && importErrors.length > 0 && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 space-y-2"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Có {importErrors.length} dòng bị bỏ qua khi nhập kho từ Excel:</span>
            </div>
            <button
              type="button"
              onClick={() => setImportErrors([])}
              className="text-amber-700 dark:text-amber-300 hover:underline font-semibold cursor-pointer shrink-0"
            >
              Đóng
            </button>
          </div>
          <ul className="list-disc pl-5 space-y-1 max-h-36 overflow-y-auto text-amber-800 dark:text-amber-300">
            {importErrors.slice(0, 10).map((err, idx) => (
              <li key={idx}>
                {typeof err === 'string'
                  ? err
                  : `Dòng ${err.row ?? idx + 1}: ${err.reason || err.message || JSON.stringify(err)}`}
              </li>
            ))}
            {importErrors.length > 10 && (
              <li className="list-none italic">
                ...và {importErrors.length - 10} lỗi khác. Vui lòng kiểm tra lại file Excel mẫu.
              </li>
            )}
          </ul>
        </div>
      )}

      {activeTab === 'reviews' ? (
        <ReviewManagement embedded products={products} />
      ) : loading ? (
        <div className="flex h-[40vh] items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[9fr_11fr] gap-5 items-start">
          {/* MAIN PANEL (45%): Product List */}
          <div className="min-w-0 bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <Input
                  placeholder="Tìm kiếm tên sản phẩm..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  inputClassName="pl-9 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Select
                  options={[
                    { value: 'all', label: 'Tất cả loại sản phẩm' },
                    ...categories.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="focus:ring-indigo-500 focus:border-indigo-500 w-full"
                />
                <Select
                  options={[
                    { value: 'all', label: 'Tất cả trạng thái' },
                    { value: 'active', label: 'Đang mở bán' },
                    { value: 'inactive', label: 'Đã khóa' },
                  ]}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="focus:ring-indigo-500 focus:border-indigo-500 w-full"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                Chỉ SP còn hàng ({inStockCount})
              </label>
            </div>

            <div className="overflow-x-auto max-h-[calc(100vh-14rem)] overflow-y-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                    <th className="px-3.5 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                      Sản phẩm
                    </th>
                    <th className="px-3.5 py-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase text-right">
                      Giá &amp; Kho
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="text-center py-12 text-sm text-slate-500">
                        Không tìm thấy sản phẩm nào phù hợp
                      </td>
                    </tr>
                  ) : (
                    filtered.map((product) => {
                      const stock = product.totalStock || 0;
                      const isInactive = product.status === 'inactive';
                      const isSelected = selectedProduct?.id === product.id;
                      return (
                        <tr
                          key={product.id}
                          tabIndex={0}
                          aria-selected={isSelected}
                          onClick={() => setSelectedProductId(product.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedProductId(product.id);
                            }
                          }}
                          className={`transition-colors cursor-pointer border-l-[3px] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                            isSelected
                              ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border-l-indigo-600 dark:border-l-indigo-400'
                              : isInactive
                                ? 'border-l-transparent bg-slate-50/60 dark:bg-slate-900/40 text-slate-500 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                                : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {product.thumbnail ? (
                                <img
                                  src={product.thumbnail}
                                  alt={product.name}
                                  className={`w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0 ${
                                    isInactive ? 'grayscale contrast-75 opacity-70' : ''
                                  }`}
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                                  <Image className="w-4 h-4 text-slate-400" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-semibold truncate ${
                                    isInactive
                                      ? 'text-slate-500 dark:text-slate-400'
                                      : 'text-slate-800 dark:text-slate-100'
                                  }`}
                                >
                                  {product.name}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="text-[11px] text-slate-400 truncate">
                                    {product.category?.name || 'Chưa phân loại'}
                                  </span>
                                  {isInactive && (
                                    <Badge variant="error" className="text-[9px] py-0 px-1.5">
                                      Đã khóa
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-right whitespace-nowrap">
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                              {product.minPrice ? formatCurrency(product.minPrice) : 'Chưa đặt giá'}
                            </div>
                            <div
                              className={`text-[11px] font-medium mt-0.5 ${
                                stock <= 5 ? 'text-rose-500' : 'text-slate-400'
                              }`}
                            >
                              Kho: {stock}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* SUB PANEL (55%): Inline Product Detail */}
          <div className="min-w-0">
            <ProductDetailModal
              inline
              product={enrichedSelectedProduct}
              onStock={(p) => setStockModalProduct(p)}
              onEdit={handleEditClick}
              onToggleStatus={handleToggleStatus}
              onDelete={handleRequestDelete}
            />
          </div>
        </div>
      )}

      <ProductFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        productToEdit={productToEdit}
        onSave={handleSaveProduct}
        categories={categories}
      />

      <StockImportModal
        isOpen={Boolean(stockModalProduct)}
        onClose={() => setStockModalProduct(null)}
        product={stockModalProduct}
        onUpdated={() => fetchData({ silent: true })}
      />

      <Modal
        isOpen={Boolean(productToDelete)}
        onClose={() => {
          if (!isDeleting) setProductToDelete(null);
        }}
        title="Xác nhận xóa sản phẩm"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={isDeleting}
              onClick={() => setProductToDelete(null)}
            >
              Hủy bỏ
            </Button>
            <Button
              variant="danger"
              icon={isDeleting ? Loader2 : Trash2}
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className={isDeleting ? '[&_svg]:animate-spin' : ''}
            >
              {isDeleting ? 'Đang xử lý...' : 'Xóa sản phẩm'}
            </Button>
          </>
        }
      >
        {productToDelete && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                Bạn có chắc chắn muốn xóa sản phẩm{' '}
                <span className="font-semibold text-slate-900 dark:text-white">
                  &ldquo;{productToDelete.name}&rdquo;
                </span>
                ?
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
              <p>
                • Sản phẩm sẽ được <strong className="text-slate-800 dark:text-slate-100">ẩn hoàn toàn</strong> khỏi danh sách quản lý của Shop và giao diện mua sắm của khách hàng.
              </p>
              <p>
                • Dữ liệu sản phẩm cùng lịch sử đơn hàng, doanh thu và đánh giá liên quan <strong className="text-slate-800 dark:text-slate-100">vẫn được lưu giữ an toàn trong cơ sở dữ liệu</strong> để phục vụ đối soát.
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
