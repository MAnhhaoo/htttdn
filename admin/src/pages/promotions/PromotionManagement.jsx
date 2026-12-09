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
  CalendarPlus,
} from 'lucide-react';
import { ExtendEndDateModal } from '@shared/components/common/ExtendEndDateModal';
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

  // Form Modal & Extend Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [extendTarget, setExtendTarget] = useState(null); // { campaign, activateAfter }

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

  const applyCampaignUpdateInPlace = useCallback(
    (updated) => {
      if (!updated?.id) return;
      setCampaigns((prev) => {
        const mapped = prev.map((item) => (item.id === updated.id ? updated : item));
        if (activeFilter === 'true') return mapped.filter((item) => Boolean(item.isActive));
        if (activeFilter === 'false') return mapped.filter((item) => !item.isActive);
        return mapped;
      });
      setSelectedCampaign((prev) => (prev?.id === updated.id ? updated : prev));
    },
    [activeFilter],
  );

  const handleToggleActive = async (campaign, e) => {
    e?.stopPropagation();
    if (togglingId === campaign.id) return;

    const nextState = !campaign.isActive;
    const isExpired = Boolean(campaign.endDate && new Date(campaign.endDate) <= new Date());

    // Nếu chương trình đã hết hạn và người dùng muốn bật lại -> bắt buộc thiết lập ngày kết thúc mới trước
    if (nextState && isExpired) {
      toast.error(
        `Chương trình "${campaign.name}" đã hết hạn. Vui lòng thiết lập lại thời gian kết thúc mới trước khi bật lại!`,
      );
      setExtendTarget({ campaign, activateAfter: true });
      return;
    }

    try {
      setTogglingId(campaign.id);
      const res = await promotionsApi.toggleActive(campaign.id, nextState);
      const updated = res?.data ?? res;
      applyCampaignUpdateInPlace(updated);
      toast.success(
        nextState
          ? `Đã kích hoạt chương trình "${campaign.name}" (${campaign.year})`
          : `Đã tắt chương trình "${campaign.name}"`,
      );
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Thay đổi trạng thái kích hoạt thất bại');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmExtend = async (isoEnd) => {
    if (!extendTarget?.campaign) return;
    const { campaign, activateAfter } = extendTarget;
    const payload = activateAfter
      ? { endDate: isoEnd, isActive: true, status: 'active' }
      : { endDate: isoEnd };
    const res = await promotionsApi.update(campaign.id, payload);
    const updated = res?.data ?? res;
    applyCampaignUpdateInPlace(updated);
    toast.success(
      activateAfter
        ? `Đã gia hạn đến ${formatDate(isoEnd)} và kích hoạt lại "${campaign.name}"!`
        : `Đã gia hạn chương trình "${campaign.name}" đến ${formatDate(isoEnd)}!`,
    );
  };

  const handleSave = async (payload) => {
    if (editingCampaign) {
      const res = await promotionsApi.update(editingCampaign.id, payload);
      const updated = res?.data ?? res;
      applyCampaignUpdateInPlace(updated);
      toast.success(`Đã cập nhật chương trình "${payload.name}"`);
      setIsModalOpen(false);
      setEditingCampaign(null);
      return;
    }
    await promotionsApi.create(payload);
    toast.success(`Đã tạo chương trình khuyến mãi "${payload.name}"`);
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
            Chương trình Khuyến mãi Hàng năm
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Mô hình Main–Sub: Kích hoạt đợt KM theo năm gồm KM theo Loại sản phẩm · Mức tiền Hóa đơn · Voucher chi tiết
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

      {/* MAIN - SUB SIDE-BY-SIDE LAYOUT (60% Main / 40% Sub) */}
      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-5 items-start">
        {/* MAIN PANEL (60%): Annual Promotion Campaigns List */}
        <div className="min-w-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Danh sách Chương trình ({campaigns.length})
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-14 text-slate-500 text-xs">
              <Loader2 className="w-5 h-5 animate-spin mr-2" /> Đang tải...
            </div>
          ) : campaigns.length === 0 ? (
            <div className="text-center py-14 text-slate-400 text-sm px-4">
              Chưa có chương trình khuyến mãi nào. Hãy bấm &quot;Tạo chương trình năm&quot;.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {campaigns.map((c) => {
                const isSelected = selectedCampaign?.id === c.id;
                const isExpired = Boolean(c.endDate && new Date(c.endDate) <= new Date());
                const isToggling = togglingId === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedCampaign(c)}
                    className={`px-3.5 py-3 cursor-pointer transition-colors border-l-[3px] space-y-2 ${
                      isSelected
                        ? 'bg-[#EEF5F1]/80 dark:bg-[#1A3A2C]/35 border-l-[#1A3A2C] dark:border-l-[#C9A84C]'
                        : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="outline" className="text-[10px]">
                            {c.year}
                          </Badge>
                          <span className="font-mono text-xs font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
                            {c.code}
                          </span>
                          {isExpired && (
                            <Badge variant="error" className="text-[10px] !py-0.5 !px-1.5">
                              Hết hạn
                            </Badge>
                          )}
                        </div>
                        <div className="font-semibold text-sm text-slate-800 dark:text-slate-100 mt-1 truncate">
                          {c.name}
                        </div>
                        {c.season && (
                          <div className="text-[11px] text-slate-400">Đợt: {c.season}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isToggling}
                          onClick={(e) => handleToggleActive(c, e)}
                          title={
                            !c.isActive && isExpired
                              ? 'Chương trình đã hết hạn — bấm để gia hạn và kích hoạt lại'
                              : c.isActive
                                ? 'Tắt chương trình khuyến mãi'
                                : 'Kích hoạt chương trình khuyến mãi'
                          }
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                            c.isActive
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : isExpired
                                ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {isToggling ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Power className="w-3 h-3" />
                          )}
                          {c.isActive ? 'ĐANG BẬT' : 'ĐANG TẮT'}
                        </button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={CalendarPlus}
                          className={`!p-1 ${
                            isExpired
                              ? 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                              : 'text-slate-500'
                          }`}
                          title="Gia hạn thời gian chương trình"
                          aria-label="Gia hạn thời gian chương trình"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExtendTarget({ campaign: c, activateAfter: false });
                          }}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Edit}
                          className="!p-1"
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
                          className="text-rose-500 hover:bg-rose-50 !p-1"
                          onClick={(e) => handleDelete(c, e)}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400">
                        {formatDate(c.startDate)} → {formatDate(c.endDate)}
                      </span>
                      <div className="inline-flex items-center gap-1">
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-[10px]">
                          {c.summary?.productDiscountCount ?? c.productDiscounts?.length ?? 0} SP
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold text-[10px]">
                          {c.summary?.invoiceTierCount ?? c.invoiceTiers?.length ?? 0} Mức HĐ
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold text-[10px]">
                          {c.summary?.voucherCount ?? c.vouchers?.length ?? 0} Voucher
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SUB PANEL (55%): 3-Tab Promotion Detail Panel */}
        <div className="min-w-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] flex flex-col overflow-hidden">
          {!selectedCampaign ? (
            <div className="flex flex-col items-center justify-center py-24 text-slate-400 text-sm">
              <Sparkles className="w-10 h-10 mb-2 opacity-30" />
              <span>Chọn một chương trình bên trái để xem chi tiết</span>
            </div>
          ) : (
            <>
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/70 dark:bg-slate-900 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block truncate">
                      Chi tiết [{selectedCampaign.year}] {selectedCampaign.code}: {selectedCampaign.name}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatDate(selectedCampaign.startDate)} → {formatDate(selectedCampaign.endDate)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-lg text-xs">
                  {[
                    { id: 'products', label: `KM Loại SP (${selectedCampaign.productDiscounts?.length || 0})`, icon: Package },
                    { id: 'tiers', label: `Mức tiền HĐ (${selectedCampaign.invoiceTiers?.length || 0})`, icon: ReceiptText },
                    { id: 'vouchers', label: `Voucher (${selectedCampaign.vouchers?.length || 0})`, icon: Ticket },
                  ].map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSubTab(t.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold transition-all ${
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

              <div className="flex-1 overflow-y-auto p-4">
                {subTab === 'products' &&
                  (selectedCampaign.productDiscounts?.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase text-[10px]">
                          <tr>
                            <th className="px-3 py-2">Sản phẩm áp dụng</th>
                            <th className="px-3 py-2">Loại SP</th>
                            <th className="px-3 py-2 text-right">Giá gốc</th>
                            <th className="px-3 py-2 text-center">Giảm</th>
                            <th className="px-3 py-2 text-right">Giá sau KM</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {selectedCampaign.productDiscounts.map((pd) => (
                            <tr key={pd.id}>
                              <td className="px-3 py-2.5">
                                <div className="font-semibold text-slate-800 dark:text-slate-100">
                                  {pd.productName}
                                </div>
                                <div className="text-[11px] text-slate-400">{pd.storeName}</div>
                              </td>
                              <td className="px-3 py-2.5 text-slate-500">{pd.categoryName}</td>
                              <td className="px-3 py-2.5 text-right text-slate-400 line-through whitespace-nowrap">
                                {formatCurrency(pd.originalPrice)}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                <Badge variant="success">
                                  -{pd.discountType === 'percentage' ? `${pd.discountValue}%` : formatCurrency(pd.discountValue)}
                                </Badge>
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-emerald-600 whitespace-nowrap">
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
                  ))}

                {subTab === 'tiers' &&
                  (selectedCampaign.invoiceTiers?.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase text-[10px]">
                          <tr>
                            <th className="px-3 py-2">Tên bậc / Loại HĐ</th>
                            <th className="px-3 py-2 text-right">Ngưỡng tối thiểu</th>
                            <th className="px-3 py-2 text-right">Ưu đãi giảm</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {selectedCampaign.invoiceTiers.map((t) => (
                            <tr key={t.id}>
                              <td className="px-3 py-2.5">
                                <div className="font-semibold text-slate-800 dark:text-slate-100">
                                  {t.tierName}
                                </div>
                                <div className="mt-0.5">
                                  <Badge variant="warning">
                                    {INVOICE_TYPE_LABELS[t.invoiceType] || t.invoiceType}
                                  </Badge>
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                                {formatCurrency(t.minOrderAmount)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-emerald-600 whitespace-nowrap">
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
                  ))}

                {subTab === 'vouchers' &&
                  (selectedCampaign.vouchers?.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase text-[10px]">
                          <tr>
                            <th className="px-3 py-2">Mã / Tên voucher</th>
                            <th className="px-3 py-2 text-center">Mức giảm</th>
                            <th className="px-3 py-2 text-center">Lượt dùng</th>
                            <th className="px-3 py-2 text-right">Trạng thái</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {selectedCampaign.vouchers.map((v) => (
                            <tr key={v.id}>
                              <td className="px-3 py-2.5">
                                <div className="font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
                                  {v.code}
                                </div>
                                <div className="text-[11px] text-slate-500">{v.name}</div>
                              </td>
                              <td className="px-3 py-2.5 text-center font-semibold whitespace-nowrap">
                                {v.discountType === 'percentage' ? `${v.discountValue}%` : formatCurrency(v.discountValue)}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                {v.usedQuantity || 0} / {v.quantity}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <Badge variant={v.status === 'active' ? 'success' : 'default'}>
                                  {v.status}
                                </Badge>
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
                  ))}
              </div>
            </>
          )}
        </div>
      </div>

      <PromotionFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingCampaign(null);
        }}
        campaignToEdit={editingCampaign}
        onSave={handleSave}
      />

      <ExtendEndDateModal
        isOpen={Boolean(extendTarget?.campaign)}
        onClose={() => setExtendTarget(null)}
        title={
          extendTarget?.activateAfter
            ? 'Gia hạn & Kích hoạt lại chương trình'
            : `Gia hạn chương trình: ${extendTarget?.campaign?.code || ''}`
        }
        itemTitle={extendTarget?.campaign?.name}
        itemCode={extendTarget?.campaign?.code}
        currentEndDate={extendTarget?.campaign?.endDate}
        description={
          extendTarget?.activateAfter
            ? 'Chương trình khuyến mãi này đã hết thời hạn áp dụng. Hãy thiết lập ngày kết thúc mới để mở lại.'
            : ''
        }
        confirmLabel={
          extendTarget?.activateAfter
            ? 'Cập nhật thời hạn & Kích hoạt'
            : 'Xác nhận gia hạn'
        }
        onConfirm={handleConfirmExtend}
      />
    </div>
  );
}
