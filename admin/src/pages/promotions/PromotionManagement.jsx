import { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Power,
  Sparkles,
  Package,
  ReceiptText,
  Ticket,
  FileSpreadsheet,
  Loader2,
  Filter,
} from 'lucide-react';
import { promotionsApi, excelApi, downloadBlobResponse } from '../../api';
import { Button, Badge, Select, useToast, useConfirm } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/formatHelpers';
import PromotionFormModal from './PromotionFormModal';

const INVOICE_TYPE_LABELS = {
  standard: 'Hóa đơn Thường',
  silver: 'Hóa đơn Bạc',
  gold: 'Hóa đơn Vàng',
  vip: 'Hóa đơn VIP',
};

export default function PromotionManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [campaigns, setCampaigns] = useState([]);
  const [availableYears, setAvailableYears] = useState([new Date().getFullYear()]);
  const [reloadKey, setReloadKey] = useState(0);
  const [exporting, setExporting] = useState(false);

  // Advanced search filters
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Master–Detail (Main–Sub) selection
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [subTab, setSubTab] = useState('products'); // 'products' | 'tiers' | 'vouchers'

  // Form Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);

  const requestKey = `${search}|${yearFilter}|${activeFilter}|${kindFilter}|${fromDate}|${toDate}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  const fetchCampaigns = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const params = {
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(yearFilter !== 'all' ? { year: Number(yearFilter) } : {}),
      ...(activeFilter !== 'all' ? { isActive: activeFilter } : {}),
      ...(kindFilter !== 'all' ? { promotionKind: kindFilter } : {}),
      ...(fromDate ? { fromDate } : {}),
      ...(toDate ? { toDate } : {}),
    };
    promotionsApi
      .list(params)
      .then((res) => {
        if (!active) return;
        const data = res?.data ?? res;
        const list = data?.list || [];
        setCampaigns(list);
        if (data?.availableYears?.length) {
          setAvailableYears(data.availableYears);
        }
        setSelectedCampaign((prev) => {
          if (!list.length) return null;
          if (!prev) return list[0];
          return list.find((c) => c.id === prev.id) || list[0];
        });
      })
      .catch((err) => {
        if (active) {
          toast.error(err?.response?.data?.message || 'Không tải được chương trình khuyến mãi');
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [search, yearFilter, activeFilter, kindFilter, fromDate, toDate, requestKey, toast]);

  const handleToggleActive = async (campaign, e) => {
    e?.stopPropagation();
    const nextState = !campaign.isActive;
    try {
      await promotionsApi.toggleActive(campaign.id, nextState);
      toast.success(
        nextState
          ? `Đã kích hoạt chương trình "${campaign.name}" (${campaign.year})`
          : `Đã tắt chương trình "${campaign.name}"`,
      );
      fetchCampaigns();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Thay đổi trạng thái kích hoạt thất bại');
    }
  };

  const handleSave = async (payload) => {
    if (editingCampaign) {
      await promotionsApi.update(editingCampaign.id, payload);
      toast.success(`Đã cập nhật chương trình "${payload.name}"`);
    } else {
      await promotionsApi.create(payload);
      toast.success(`Đã tạo chương trình khuyến mãi "${payload.name}"`);
    }
    setIsModalOpen(false);
    setEditingCampaign(null);
    await fetchCampaigns();
  };

  const handleDelete = async (campaign, e) => {
    e?.stopPropagation();
    const ok = await confirm(`Bạn có chắc muốn xóa mềm chương trình "${campaign.name}"?`);
    if (!ok) return;
    try {
      await promotionsApi.remove(campaign.id);
      toast.success(`Đã xóa chương trình "${campaign.name}"`);
      fetchCampaigns();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Xóa chương trình thất bại');
    }
  };

  const handleExportExcel = async () => {
    try {
      setExporting(true);
      const res = await excelApi.exportPromotions({
        ...(yearFilter !== 'all' ? { year: Number(yearFilter) } : {}),
      });
      await downloadBlobResponse(res, 'MIVA_KhuyenMai_3Tang.xlsx');
      toast.success('Đã xuất file Excel chương trình khuyến mãi');
    } catch {
      toast.error('Xuất Excel thất bại');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-[#C9A84C]" />
            Chương trình Khuyến mãi Hàng năm (3 Tầng)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Mô hình Main–Sub: Kích hoạt đợt KM theo năm gồm KM Sản phẩm · Mức loại &amp; Mức tiền Hóa đơn · Voucher chi tiết
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" icon={FileSpreadsheet} onClick={handleExportExcel} disabled={exporting}>
            {exporting ? 'Đang xuất...' : 'Xuất Excel'}
          </Button>
          <Button
            icon={Plus}
            onClick={() => {
              setEditingCampaign(null);
              setIsModalOpen(true);
            }}
          >
            Tạo chương trình năm
          </Button>
        </div>
      </div>

      {/* Filter & Advanced Search Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
          <div className="md:col-span-2 flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg px-3 py-2">
            <Search className="w-4 h-4 text-slate-400 mr-2" />
            <input
              type="text"
              placeholder="Tìm mã, tên chương trình, mùa/đợt..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-transparent border-none outline-none text-sm w-full dark:text-slate-100"
            />
          </div>
          <Select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Tất cả các năm' },
              ...availableYears.map((y) => ({ value: String(y), label: `Năm ${y}` })),
            ]}
          />
          <Select
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Tất cả kích hoạt' },
              { value: 'true', label: 'Đang kích hoạt' },
              { value: 'false', label: 'Chưa kích hoạt / Tắt' },
            ]}
          />
          <Button variant="outline" size="sm" icon={Filter} onClick={() => setShowAdvanced((v) => !v)}>
            {showAdvanced ? 'Ẩn lọc nâng cao' : 'Lọc nâng cao'}
          </Button>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Select
              label="Loại khuyến mãi chứa trong CT"
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
              options={[
                { value: 'all', label: 'Tất cả loại KM' },
                { value: 'product_discount', label: 'Có KM Sản phẩm' },
                { value: 'invoice_tier', label: 'Có Mức tiền Hóa đơn' },
                { value: 'voucher', label: 'Có Voucher đi kèm' },
              ]}
            />
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Từ ngày</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Đến ngày</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>
        )}
      </div>

      {/* MAIN FORM: Annual Promotion Campaigns Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            MAIN — Danh sách Chương trình Khuyến mãi ({campaigns.length})
          </span>
          <span className="text-xs text-slate-400">
            Chọn 1 dòng để xem chi tiết 3 loại khuyến mãi ở khung Sub bên dưới
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-14 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Đang tải...
          </div>
        ) : campaigns.length === 0 ? (
          <div className="text-center py-14 text-slate-400 text-sm">
            Chưa có chương trình khuyến mãi nào. Hãy bấm &quot;Tạo chương trình năm&quot;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Năm / Mã CT</th>
                  <th className="px-4 py-3">Tên chương trình</th>
                  <th className="px-4 py-3">Thời hạn</th>
                  <th className="px-4 py-3 text-center">Cấu trúc 3 loại KM</th>
                  <th className="px-4 py-3 text-center">Kích hoạt</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {campaigns.map((c) => {
                  const isSelected = selectedCampaign?.id === c.id;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCampaign(c)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline">{c.year}</Badge>
                          <span className="font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
                            {c.code}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">{c.name}</div>
                        {c.season && <div className="text-xs text-slate-400">Đợt: {c.season}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDate(c.startDate)} → {formatDate(c.endDate)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex items-center gap-1.5 text-xs">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                            {c.summary?.productDiscountCount ?? c.productDiscounts?.length ?? 0} SP
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold">
                            {c.summary?.invoiceTierCount ?? c.invoiceTiers?.length ?? 0} Mức HĐ
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                            {c.summary?.voucherCount ?? c.vouchers?.length ?? 0} Voucher
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={(e) => handleToggleActive(c, e)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-colors ${
                            c.isActive
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          {c.isActive ? 'ĐANG BẬT' : 'ĐANG TẮT'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Edit}
                            title="Chỉnh sửa chương trình"
                            aria-label="Chỉnh sửa chương trình"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingCampaign(c);
                              setIsModalOpen(true);
                            }}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            title="Xóa mềm"
                            aria-label="Xóa mềm"
                            className="text-rose-500 hover:bg-rose-50"
                            onClick={(e) => handleDelete(c, e)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SUB FORM: 3-Tab Promotion Detail Panel */}
      {selectedCampaign && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                SUB — Chi tiết Chương trình [{selectedCampaign.year}] {selectedCampaign.code}: {selectedCampaign.name}
              </span>
            </div>
            <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-lg text-xs">
              {[
                { id: 'products', label: `1. KM Sản phẩm (${selectedCampaign.productDiscounts?.length || 0})`, icon: Package },
                { id: 'tiers', label: `2. Mức tiền Hóa đơn (${selectedCampaign.invoiceTiers?.length || 0})`, icon: ReceiptText },
                { id: 'vouchers', label: `3. Voucher (${selectedCampaign.vouchers?.length || 0})`, icon: Ticket },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-all ${
                      subTab === t.id
                        ? 'bg-white dark:bg-slate-900 text-[#1A3A2C] dark:text-[#DEC47E] shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4">
            {subTab === 'products' && (
              selectedCampaign.productDiscounts?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2">Sản phẩm áp dụng</th>
                        <th className="px-3 py-2">Danh mục</th>
                        <th className="px-3 py-2">Gian hàng</th>
                        <th className="px-3 py-2 text-right">Giá gốc</th>
                        <th className="px-3 py-2 text-center">Mức giảm</th>
                        <th className="px-3 py-2 text-right">Giá sau KM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedCampaign.productDiscounts.map((pd) => (
                        <tr key={pd.id}>
                          <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                            {pd.productName}
                          </td>
                          <td className="px-3 py-2.5 text-slate-500">{pd.categoryName}</td>
                          <td className="px-3 py-2.5 text-slate-500">{pd.storeName}</td>
                          <td className="px-3 py-2.5 text-right text-slate-400 line-through">
                            {formatCurrency(pd.originalPrice)}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <Badge variant="success">
                              -{pd.discountType === 'percentage' ? `${pd.discountValue}%` : formatCurrency(pd.discountValue)}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold text-emerald-600">
                            {formatCurrency(pd.salePrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-400 text-center py-8">
                  Chương trình này chưa cấu hình sản phẩm giảm giá riêng.
                </p>
              )
            )}

            {subTab === 'tiers' && (
              selectedCampaign.invoiceTiers?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2">Tên bậc hóa đơn</th>
                        <th className="px-3 py-2">Phân loại HĐ</th>
                        <th className="px-3 py-2 text-right">Ngưỡng tối thiểu</th>
                        <th className="px-3 py-2 text-right">Ngưỡng tối đa</th>
                        <th className="px-3 py-2 text-center">Ưu đãi giảm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedCampaign.invoiceTiers.map((t) => (
                        <tr key={t.id}>
                          <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                            {t.tierName}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant="warning">
                              {INVOICE_TYPE_LABELS[t.invoiceType] || t.invoiceType}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium">
                            {formatCurrency(t.minOrderAmount)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-500">
                            {t.maxOrderAmount ? formatCurrency(t.maxOrderAmount) : 'Không giới hạn'}
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-emerald-600">
                            -{t.discountType === 'percentage' ? `${t.discountValue}%` : formatCurrency(t.discountValue)}
                            {t.maxDiscountAmount ? ` (tối đa ${formatCurrency(t.maxDiscountAmount)})` : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-400 text-center py-8">
                  Chương trình này chưa cấu hình bậc giảm theo mức tiền hóa đơn.
                </p>
              )
            )}

            {subTab === 'vouchers' && (
              selectedCampaign.vouchers?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2">Mã Voucher</th>
                        <th className="px-3 py-2">Tên voucher</th>
                        <th className="px-3 py-2 text-center">Mức giảm</th>
                        <th className="px-3 py-2 text-right">Đơn tối thiểu</th>
                        <th className="px-3 py-2 text-center">Đã dùng / Tổng</th>
                        <th className="px-3 py-2">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedCampaign.vouchers.map((v) => (
                        <tr key={v.id}>
                          <td className="px-3 py-2.5 font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
                            {v.code}
                          </td>
                          <td className="px-3 py-2.5">{v.name}</td>
                          <td className="px-3 py-2.5 text-center font-semibold">
                            {v.discountType === 'percentage' ? `${v.discountValue}%` : formatCurrency(v.discountValue)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {v.minOrderAmount ? formatCurrency(v.minOrderAmount) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {v.usedQuantity || 0} / {v.quantity}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant={v.status === 'active' ? 'success' : 'default'}>{v.status}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-400 text-center py-8">
                  Chưa có voucher nào được gắn với chương trình này. Tạo hoặc chỉnh sửa ở tab &quot;Mã giảm giá Sàn&quot; và chọn chương trình này.
                </p>
              )
            )}
          </div>
        </div>
      )}

      <PromotionFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingCampaign(null);
        }}
        campaignToEdit={editingCampaign}
        onSave={handleSave}
      />
    </div>
  );
}
