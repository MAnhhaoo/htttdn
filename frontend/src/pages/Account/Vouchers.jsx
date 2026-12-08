import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  Ticket,
  Search,
  CheckCircle2,
  Store,
  Sparkles,
  ShoppingBag,
} from 'lucide-react';
import { voucherService } from '../../services/voucherService';
import { formatPrice } from '../../utils/formatPrice';
import { useToast } from '../../components/common/Toast/Toast';
import VoucherDetailPanel from './components/VoucherDetailPanel';

const formatDate = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

export default function Vouchers() {
  const user = useSelector((state) => state.auth.user);
  const userId = user?.id || user?.userID || 'guest';
  const toast = useToast();

  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [collectedIds, setCollectedIds] = useState(() =>
    voucherService.getCollectedIds(userId),
  );
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'collected' | 'platform' | 'shop'
  const [search, setSearch] = useState('');
  const [copiedCode, setCopiedCode] = useState('');
  const detailPanelRef = useRef(null);

  useEffect(() => {
    setCollectedIds(voucherService.getCollectedIds(userId));
  }, [userId]);

  const loadVouchers = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const data = await voucherService.getAvailable();
      const list = Array.isArray(data) ? data : data?.list || [];
      setVouchers(list);
    } catch {
      const msg = 'Không thể tải danh sách voucher hệ thống. Vui lòng thử lại.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadVouchers();
  }, [loadVouchers]);

  const handleSelectVoucher = (voucher) => {
    setSelectedVoucher(voucher);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      requestAnimationFrame(() => {
        detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const handleCollect = (e, voucher) => {
    e?.stopPropagation();
    const next = voucherService.collectVoucher(userId, voucher.id);
    setCollectedIds(next);
    toast.success(`Đã thu thập mã ${voucher.code}`);
  };

  const handleCopyCode = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    toast.success(`Đã sao chép mã ${code}`);
    setTimeout(() => setCopiedCode(''), 2000);
  };

  const filteredVouchers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (activeTab === 'collected' && !collectedIds.includes(v.id)) return false;
      if (activeTab === 'platform' && v.scope !== 'platform') return false;
      if (activeTab === 'shop' && v.scope !== 'vendor') return false;
      if (q) {
        const hay = `${v.code || ''} ${v.name || ''} ${v.vendor?.storeName || ''} ${v.vendor?.fullName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vouchers, activeTab, collectedIds, search]);

  const collectedCount = useMemo(
    () => vouchers.filter((v) => collectedIds.includes(v.id)).length,
    [vouchers, collectedIds],
  );

  const renderDiscountLabel = (v) => {
    if (v.discountType === 'percentage') {
      return `Giảm ${Number(v.discountValue)}%`;
    }
    return `Giảm ${formatPrice(v.discountValue)}`;
  };

  return (
    <div className="w-full space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-light-text dark:text-dark-text flex items-center gap-2.5">
            <Ticket className="w-7 h-7 text-primary" />
            Kho Voucher &amp; Ưu đãi
          </h1>
          <p className="text-sm text-light-muted dark:text-dark-muted mt-1">
            Khám phá và thu thập các mã giảm giá từ sàn MIVA và các gian hàng đối tác.
          </p>
        </div>
        <Link
          to="/cart"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold transition shadow-xs self-start sm:self-auto"
        >
          <ShoppingBag className="w-4 h-4" />
          Dùng ngay tại Giỏ hàng
        </Link>
      </div>

      {/* Main-Sub Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* MAIN PANEL: Voucher List */}
        <div className="lg:col-span-8 card-surface rounded-2xl p-5 sm:p-6 space-y-4">
          {/* Search & Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-light-border dark:border-dark-border">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: `Tất cả (${vouchers.length})` },
                { id: 'collected', label: `Đã thu thập (${collectedCount})` },
                { id: 'platform', label: 'Sàn MIVA' },
                { id: 'shop', label: 'Gian hàng' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-light-surface dark:bg-dark-surface text-light-muted dark:text-dark-muted hover:text-light-text dark:hover:text-dark-text'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-light-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã hoặc tên voucher..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-light-border dark:border-dark-border bg-light-surface/60 dark:bg-dark-surface text-light-text dark:text-dark-text outline-none focus:border-primary"
              />
            </div>
          </div>

          {/* Voucher Cards */}
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-light-muted text-sm gap-2">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              <span>Đang tải kho voucher...</span>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="py-12 px-4 text-center space-y-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900"
            >
              <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{loadError}</p>
              <button
                type="button"
                onClick={loadVouchers}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold transition cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : filteredVouchers.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Ticket className="w-12 h-12 mx-auto text-light-muted/40" />
              <p className="text-sm font-medium text-light-text dark:text-dark-text">
                {activeTab === 'collected'
                  ? 'Bạn chưa thu thập voucher nào'
                  : 'Không tìm thấy voucher phù hợp'}
              </p>
              <p className="text-xs text-light-muted dark:text-dark-muted">
                {activeTab === 'collected'
                  ? 'Hãy chuyển sang tab "Tất cả" để thu thập ưu đãi ngay.'
                  : 'Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredVouchers.map((v) => {
                const isCollected = collectedIds.includes(v.id);
                const isSelected = selectedVoucher?.id === v.id;
                const remaining = Math.max(0, Number(v.quantity || 0) - Number(v.usedQuantity || 0));
                const shopName = v.vendor?.storeName || v.vendor?.fullName;

                return (
                  <div
                    key={v.id}
                    onClick={() => handleSelectVoucher(v)}
                    className={`group relative rounded-2xl border p-4 cursor-pointer transition-all flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'border-primary ring-2 ring-primary/20 bg-primary/5 dark:bg-primary/10 shadow-sm'
                        : 'border-light-border dark:border-dark-border bg-white dark:bg-dark-card hover:border-primary/60 hover:shadow-xs'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            v.scope === 'platform'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800'
                          }`}
                        >
                          {v.scope === 'platform' ? (
                            <>
                              <Sparkles className="w-3 h-3" /> Toàn sàn MIVA
                            </>
                          ) : (
                            <>
                              <Store className="w-3 h-3" /> {shopName || 'Gian hàng'}
                            </>
                          )}
                        </span>
                        <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-lg">
                          {v.code}
                        </span>
                      </div>

                      <div>
                        <p className="text-base font-extrabold text-primary">
                          {renderDiscountLabel(v)}
                        </p>
                        <h3 className="text-xs font-semibold text-light-text dark:text-dark-text line-clamp-1 mt-0.5">
                          {v.name}
                        </h3>
                      </div>

                      <div className="text-[11px] text-light-muted dark:text-dark-muted space-y-0.5">
                        <p>
                          Đơn tối thiểu:{' '}
                          <span className="font-semibold text-light-text dark:text-dark-text">
                            {v.minOrderAmount ? formatPrice(v.minOrderAmount) : '0 đ'}
                          </span>
                        </p>
                        <p>
                          HSD: {formatDate(v.endDate)} • Còn {remaining} lượt
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-light-border/60 dark:border-dark-border/60 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-primary group-hover:underline">
                        Xem chi tiết →
                      </span>

                      {isCollected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đã thu thập
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => handleCollect(e, v)}
                          className="px-3 py-1 rounded-xl bg-primary hover:bg-primary-dark text-white text-[11px] font-bold transition shadow-xs"
                        >
                          Thu thập
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SUB PANEL: Voucher Detail */}
        <div
          ref={detailPanelRef}
          className="lg:col-span-4 card-surface rounded-2xl p-5 sm:p-6 lg:sticky lg:top-36 scroll-mt-36 min-h-[280px] flex flex-col"
        >
          <VoucherDetailPanel
            voucher={selectedVoucher}
            isCollected={selectedVoucher ? collectedIds.includes(selectedVoucher.id) : false}
            copiedCode={copiedCode}
            formatDate={formatDate}
            renderDiscountLabel={renderDiscountLabel}
            onClose={() => setSelectedVoucher(null)}
            onCopyCode={handleCopyCode}
            onCollect={handleCollect}
          />
        </div>
      </div>
    </div>
  );
}
