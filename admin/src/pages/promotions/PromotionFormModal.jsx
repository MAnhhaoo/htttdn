import { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, Loader2, Search, Package, ReceiptText } from 'lucide-react';
import { Modal, Button, Input, Select } from '../../components/ui';
import { productsApi } from '../../api';
import { formatCurrency } from '../../utils/formatHelpers';

function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ''
    : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function toIsoDate(dateStr, endOfDay = false) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (endOfDay) dt.setHours(23, 59, 59, 999);
  return dt.toISOString();
}

const currentYear = new Date().getFullYear();

const emptyCampaign = () => ({
  code: '',
  name: '',
  description: '',
  year: currentYear,
  season: '',
  startDate: `${currentYear}-01-01`,
  endDate: `${currentYear}-12-31`,
  isActive: false,
  productDiscounts: [],
  invoiceTiers: [],
});

function buildCampaignForm(campaignToEdit) {
  if (!campaignToEdit) return emptyCampaign();
  return {
    code: campaignToEdit.code || '',
    name: campaignToEdit.name || '',
    description: campaignToEdit.description || '',
    year: campaignToEdit.year || currentYear,
    season: campaignToEdit.season || '',
    startDate: toDateInput(campaignToEdit.startDate),
    endDate: toDateInput(campaignToEdit.endDate),
    isActive: Boolean(campaignToEdit.isActive),
    productDiscounts: (campaignToEdit.productDiscounts || []).map((pd) => ({
      productId: pd.productId,
      productName: pd.productName || 'Sản phẩm',
      originalPrice: pd.originalPrice || 0,
      discountType: pd.discountType || 'percentage',
      discountValue: pd.discountValue ?? 10,
      maxDiscountAmount: pd.maxDiscountAmount ?? '',
    })),
    invoiceTiers: (campaignToEdit.invoiceTiers || []).map((t) => ({
      tierName: t.tierName || '',
      invoiceType: t.invoiceType || 'standard',
      minOrderAmount: t.minOrderAmount ?? 500000,
      maxOrderAmount: t.maxOrderAmount ?? '',
      discountType: t.discountType || 'fixed_amount',
      discountValue: t.discountValue ?? 50000,
      maxDiscountAmount: t.maxDiscountAmount ?? '',
    })),
  };
}

export default function PromotionFormModal({ isOpen, onClose, campaignToEdit, onSave }) {
  const resetKey = isOpen ? (campaignToEdit?.id ?? 'new') : 'closed';
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  const [form, setForm] = useState(() => buildCampaignForm(campaignToEdit));
  const [products, setProducts] = useState([]);
  const [productSearch, setProductSearch] = useState('');
  const [productsLoadedForKey, setProductsLoadedForKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    if (isOpen) {
      setError('');
      setProductSearch('');
      setForm(buildCampaignForm(campaignToEdit));
    }
  }

  const loadingProducts = isOpen && productsLoadedForKey !== resetKey;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    productsApi
      .getProducts({ page: 1, itemPerPage: 100 })
      .then((res) => {
        if (!active) return;
        const raw = res?.data ?? res;
        setProducts(Array.isArray(raw) ? raw : raw?.list || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setProductsLoadedForKey(resetKey);
      });
    return () => {
      active = false;
    };
  }, [isOpen, resetKey]);

  const selectedProductIds = useMemo(
    () => new Set(form.productDiscounts.map((pd) => pd.productId)),
    [form.productDiscounts],
  );

  const availableProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products
      .filter((p) => !selectedProductIds.has(p.id))
      .filter((p) => !q || (p.name || '').toLowerCase().includes(q));
  }, [products, selectedProductIds, productSearch]);

  const handleAddProduct = (prod) => {
    setForm((prev) => ({
      ...prev,
      productDiscounts: [
        ...prev.productDiscounts,
        {
          productId: prod.id,
          productName: prod.name,
          originalPrice: Number(prod.minPrice || 0),
          discountType: 'percentage',
          discountValue: 15,
          maxDiscountAmount: '',
        },
      ],
    }));
  };

  const handleAddInvoiceTier = () => {
    setForm((prev) => ({
      ...prev,
      invoiceTiers: [
        ...prev.invoiceTiers,
        {
          tierName: 'Hóa đơn Vàng (từ 1 triệu)',
          invoiceType: 'gold',
          minOrderAmount: 1000000,
          maxOrderAmount: '',
          discountType: 'fixed_amount',
          discountValue: 100000,
          maxDiscountAmount: '',
        },
      ],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (!form.code.trim() || !form.name.trim()) {
        throw new Error('Vui lòng nhập Mã và Tên chương trình khuyến mãi.');
      }
      if (!form.startDate || !form.endDate || form.endDate < form.startDate) {
        throw new Error('Ngày kết thúc phải sau ngày bắt đầu.');
      }
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        description: form.description.trim() || null,
        year: Number(form.year),
        season: form.season.trim() || null,
        startDate: toIsoDate(form.startDate, false),
        endDate: toIsoDate(form.endDate, true),
        isActive: Boolean(form.isActive),
        status: form.isActive ? 'active' : 'draft',
        productDiscounts: form.productDiscounts.map((pd) => ({
          productId: pd.productId,
          discountType: pd.discountType,
          discountValue: Number(pd.discountValue),
          maxDiscountAmount:
            pd.maxDiscountAmount !== '' && pd.maxDiscountAmount !== null
              ? Number(pd.maxDiscountAmount)
              : null,
        })),
        invoiceTiers: form.invoiceTiers.map((t) => ({
          tierName: t.tierName.trim(),
          invoiceType: t.invoiceType,
          minOrderAmount: Number(t.minOrderAmount),
          maxOrderAmount:
            t.maxOrderAmount !== '' && t.maxOrderAmount !== null
              ? Number(t.maxOrderAmount)
              : null,
          discountType: t.discountType,
          discountValue: Number(t.discountValue),
          maxDiscountAmount:
            t.maxDiscountAmount !== '' && t.maxDiscountAmount !== null
              ? Number(t.maxDiscountAmount)
              : null,
        })),
      };
      setSaving(true);
      await onSave(payload);
    } catch (err) {
      const msg =
        err?.response?.data?.errors?.map((i) => i.message).join(' ') ||
        err?.response?.data?.message ||
        err?.message ||
        'Lưu chương trình khuyến mãi thất bại';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !saving && onClose()}
      title={campaignToEdit ? `Chỉnh sửa Chương trình: ${campaignToEdit.code}` : 'Tạo Chương trình Khuyến mãi Năm'}
      maxWidth="max-w-4xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Hủy
          </Button>
          <Button variant="primary" type="submit" form="promotion-campaign-form" disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
            {saving ? 'Đang lưu...' : 'Lưu chương trình'}
          </Button>
        </>
      }
    >
      <form id="promotion-campaign-form" onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {/* General Info */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Input
            label="Mã chương trình *"
            required
            placeholder="VD: TET-2026"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
          />
          <Input
            label="Tên chương trình *"
            required
            placeholder="VD: Siêu Sale Hè 2026"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="Năm áp dụng *"
              type="number"
              required
              min="2020"
              max="2100"
              value={form.year}
              onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
            />
            <Input
              label="Đợt / Mùa"
              placeholder="Hè, Tết, 11.11..."
              value={form.season}
              onChange={(e) => setForm({ ...form, season: e.target.value })}
            />
          </div>
          <Input
            label="Ngày bắt đầu *"
            type="date"
            required
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
          />
          <Input
            label="Ngày kết thúc *"
            type="date"
            required
            value={form.endDate}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
          />
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="w-4 h-4 accent-[#1A3A2C]"
              />
              Kích hoạt ngay chương trình này
            </label>
          </div>
        </div>

        {/* Tier 1: KM SP */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-emerald-600" />
                Tầng 1: Khuyến mãi theo từng Sản phẩm ({form.productDiscounts.length} SP)
              </h3>
              <p className="text-xs text-slate-500">
                Chỉ những sản phẩm được thêm vào danh sách bên dưới mới được giảm giá trong đợt này; các sản phẩm khác giữ nguyên giá gốc.
              </p>
            </div>
          </div>

          {/* Product Picker */}
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center bg-white dark:bg-slate-900 rounded-md px-2.5 py-1.5 border border-slate-200 dark:border-slate-700">
              <Search className="w-4 h-4 text-slate-400 mr-2" />
              <input
                type="text"
                placeholder="Tìm sản phẩm để thêm vào chương trình KM..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="bg-transparent border-none outline-none text-xs w-full dark:text-slate-100"
              />
            </div>
            {loadingProducts ? (
              <p className="text-xs text-slate-400">Đang tải danh sách sản phẩm...</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {availableProducts.slice(0, 20).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleAddProduct(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:text-emerald-700 transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span className="truncate max-w-[200px]">{p.name}</span>
                  </button>
                ))}
                {availableProducts.length === 0 && (
                  <span className="text-xs text-slate-400">Không còn sản phẩm phù hợp để thêm.</span>
                )}
              </div>
            )}
          </div>

          {form.productDiscounts.length > 0 && (
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {form.productDiscounts.map((pd, idx) => (
                <div
                  key={pd.productId}
                  className="grid grid-cols-12 gap-2 items-center p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <div className="col-span-4 truncate font-medium text-slate-800 dark:text-slate-100">
                    <div>{pd.productName}</div>
                    {pd.originalPrice > 0 && (
                      <div className="text-[11px] text-slate-400">Giá gốc: {formatCurrency(pd.originalPrice)}</div>
                    )}
                  </div>
                  <div className="col-span-3">
                    <Select
                      value={pd.discountType}
                      options={[
                        { value: 'percentage', label: 'Giảm %' },
                        { value: 'fixed_amount', label: 'Giảm VNĐ' },
                      ]}
                      onChange={(e) => {
                        const next = [...form.productDiscounts];
                        next[idx] = { ...pd, discountType: e.target.value };
                        setForm({ ...form, productDiscounts: next });
                      }}
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="1"
                      max={pd.discountType === 'percentage' ? 100 : 999999999}
                      value={pd.discountValue}
                      onChange={(e) => {
                        const next = [...form.productDiscounts];
                        next[idx] = { ...pd, discountValue: e.target.value };
                        setForm({ ...form, productDiscounts: next });
                      }}
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="0"
                      placeholder="Trần giảm"
                      value={pd.maxDiscountAmount}
                      onChange={(e) => {
                        const next = [...form.productDiscounts];
                        next[idx] = { ...pd, maxDiscountAmount: e.target.value };
                        setForm({ ...form, productDiscounts: next });
                      }}
                    />
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          productDiscounts: form.productDiscounts.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tier 2: Invoice Tiers */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <ReceiptText className="w-4 h-4 text-amber-600" />
                Tầng 2: Mức loại &amp; Mức tiền Hóa đơn ({form.invoiceTiers.length} bậc)
              </h3>
              <p className="text-xs text-slate-500">
                Tự động giảm theo tổng tiền hóa đơn sau KM SP (chọn bậc cao nhất đạt điều kiện).
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" icon={Plus} onClick={handleAddInvoiceTier}>
              Thêm bậc hóa đơn
            </Button>
          </div>

          {form.invoiceTiers.map((tier, idx) => (
            <div
              key={idx}
              className="grid grid-cols-12 gap-2 items-end p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30"
            >
              <div className="col-span-3">
                <Input
                  label="Tên bậc"
                  required
                  value={tier.tierName}
                  onChange={(e) => {
                    const next = [...form.invoiceTiers];
                    next[idx] = { ...tier, tierName: e.target.value };
                    setForm({ ...form, invoiceTiers: next });
                  }}
                />
              </div>
              <div className="col-span-2">
                <Select
                  label="Loại HĐ"
                  value={tier.invoiceType}
                  options={[
                    { value: 'standard', label: 'Thường' },
                    { value: 'silver', label: 'Bạc (Silver)' },
                    { value: 'gold', label: 'Vàng (Gold)' },
                    { value: 'vip', label: 'VIP' },
                  ]}
                  onChange={(e) => {
                    const next = [...form.invoiceTiers];
                    next[idx] = { ...tier, invoiceType: e.target.value };
                    setForm({ ...form, invoiceTiers: next });
                  }}
                />
              </div>
              <div className="col-span-2">
                <Input
                  label="Mức tối thiểu (₫)"
                  type="number"
                  min="1"
                  required
                  value={tier.minOrderAmount}
                  onChange={(e) => {
                    const next = [...form.invoiceTiers];
                    next[idx] = { ...tier, minOrderAmount: e.target.value };
                    setForm({ ...form, invoiceTiers: next });
                  }}
                />
              </div>
              <div className="col-span-2">
                <Select
                  label="Kiểu giảm"
                  value={tier.discountType}
                  options={[
                    { value: 'fixed_amount', label: 'Số tiền (₫)' },
                    { value: 'percentage', label: 'Phần trăm (%)' },
                  ]}
                  onChange={(e) => {
                    const next = [...form.invoiceTiers];
                    next[idx] = { ...tier, discountType: e.target.value };
                    setForm({ ...form, invoiceTiers: next });
                  }}
                />
              </div>
              <div className="col-span-2">
                <Input
                  label="Giá trị giảm"
                  type="number"
                  min="1"
                  required
                  value={tier.discountValue}
                  onChange={(e) => {
                    const next = [...form.invoiceTiers];
                    next[idx] = { ...tier, discountValue: e.target.value };
                    setForm({ ...form, invoiceTiers: next });
                  }}
                />
              </div>
              <div className="col-span-1 text-right pb-1">
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      invoiceTiers: form.invoiceTiers.filter((_, i) => i !== idx),
                    })
                  }
                  className="p-2 text-rose-500 hover:bg-rose-50 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </form>
    </Modal>
  );
}
