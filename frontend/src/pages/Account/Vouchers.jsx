import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  Ticket,
  Search,
  CheckCircle2,
  Copy,
  Check,
  Store,
  Sparkles,
  Calendar,
  Tag,
  ShoppingBag,
  Layers,
  X,
} from 'lucide-react';
import { voucherService } from '../../services/voucherService';
import { formatPrice } from '../../utils/formatPrice';
import { useToast } from '../../components/common/Toast/Toast';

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
  const [collectedIds, setCollectedIds] = useState(() =>
    voucherService.getCollectedIds(userId)
  );
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'collected' | 'platform' | 'shop'
  const [search, setSearch] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  useEffect(() => {
    setCollectedIds(voucherService.getCollectedIds(userId));
  }, [userId]);

  useEffect(() => {
    let mounted = true;
    const loadVouchers = async () => {
      try {
        setLoading(true);
        const data = await voucherService.getAvailable();
        const list = Array.isArray(data) ? data : data?.list || [];
        if (mounted) {
          setVouchers(list);
        }
      } catch (err) {
        console.error('Lỗi tải danh sách voucher:', err);
        toast.error('Không thể tải danh sách voucher hệ thống');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadVouchers();
    return () => {
      mounted = false;
    };
  }, []);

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
    [vouchers, collectedIds]
  );

  const renderDiscountLabel = (v) => {
    if (v.discountType === 'percentage') {
      return `Giảm ${Number(v.discountValue)}%`;
    }
    return `Giảm ${formatPrice(v.discountValue)}`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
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

      {/* Main-Sub Layout: 2/3 Main List + 1/3 Sub Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* MAIN PANEL (2/3): Voucher List */}
        <div className="lg:col-span-2 card-surface rounded-2xl p-4 sm:p-5 space-y-4">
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
                    onClick={() => setSelectedVoucher(v)}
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

        {/* SUB PANEL (1/3): Voucher Detail */}
        <div className="lg:col-span-1 card-surface rounded-2xl p-5 lg:sticky lg:top-24 min-h-[260px] flex flex-col">
          {!selectedVoucher ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-light-muted dark:text-dark-muted space-y-2">
              <Ticket className="w-10 h-10 text-light-muted/30" />
              <p className="text-xs font-medium">
                Chọn một voucher ở khung bên trái để xem chi tiết ưu đãi và điều kiện áp dụng.
              </p>
            </div>
          ) : (() => {
            const v = selectedVoucher;
            const isCollected = collectedIds.includes(v.id);
            const remaining = Math.max(0, Number(v.quantity || 0) - Number(v.usedQuantity || 0));
            const shopName = v.vendor?.storeName || v.vendor?.fullName;
            const products = (v.details || []).map((d) => d.product).filter(Boolean);

            return (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                      Chi tiết Voucher
                    </span>
                    <h2 className="text-base font-bold text-light-text dark:text-dark-text mt-0.5">
                      {v.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedVoucher(null)}
                    className="p-1 rounded-lg text-light-muted hover:text-light-text"
                    title="Đóng chi tiết"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Code & Discount Banner */}
                <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-extrabold text-primary tracking-wider">
                      {v.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(v.code)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-dark-card border border-primary/30 text-[11px] font-semibold text-primary hover:bg-primary hover:text-white transition"
                    >
                      {copiedCode === v.code ? (
                        <>
                          <Check className="w-3 h-3" /> Đã chép
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Sao chép
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xl font-extrabold text-light-text dark:text-dark-text">
                    {renderDiscountLabel(v)}
                  </p>
                  {v.maxDiscountAmount && (
                    <p className="text-xs text-light-muted dark:text-dark-muted">
                      Giảm tối đa: <strong>{formatPrice(v.maxDiscountAmount)}</strong>
                    </p>
                  )}
                </div>

                {/* Metadata */}
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-light-muted dark:text-dark-muted flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5" /> Đơn tối thiểu
                    </span>
                    <span className="font-semibold text-light-text dark:text-dark-text">
                      {v.minOrderAmount ? formatPrice(v.minOrderAmount) : 'Không yêu cầu'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-light-muted dark:text-dark-muted flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" /> Thời gian áp dụng
                    </span>
                    <span className="font-semibold text-light-text dark:text-dark-text">
                      {formatDate(v.startDate)} → {formatDate(v.endDate)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-light-muted dark:text-dark-muted flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" /> Số lượng còn lại
                    </span>
                    <span className="font-semibold text-light-text dark:text-dark-text">
                      {remaining} / {v.quantity} (Tối đa {v.perUserLimit || 1} lần/khách)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-light-muted dark:text-dark-muted flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5" /> Phạm vi áp dụng
                    </span>
                    <span className="font-semibold text-light-text dark:text-dark-text">
                      {v.scope === 'platform'
                        ? 'Toàn sàn MIVA'
                        : shopName || 'Gian hàng đối tác'}
                    </span>
                  </div>
                </div>

                {/* Applicable Products */}
                {products.length > 0 && (
                  <div className="pt-3 border-t border-light-border dark:border-dark-border space-y-2">
                    <p className="text-xs font-bold text-light-text dark:text-dark-text">
                      Sản phẩm áp dụng ({products.length}):
                    </p>
                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                      {products.map((prod) => (
                        <Link
                          key={prod.id}
                          to={`/products/${prod.id}`}
                          className="block px-3 py-2 rounded-xl bg-light-surface/70 dark:bg-dark-surface hover:bg-primary/10 text-xs font-medium text-light-text dark:text-dark-text hover:text-primary transition truncate"
                        >
                          {prod.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Primary CTA */}
                <div className="pt-3 border-t border-light-border dark:border-dark-border flex flex-col gap-2">
                  {isCollected ? (
                    <>
                      <div className="w-full py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        Bạn đã thu thập voucher này
                      </div>
                      <Link
                        to="/cart"
                        className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        Áp dụng ngay tại Giỏ hàng
                      </Link>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleCollect(null, v)}
                      className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs"
                    >
                      <Ticket className="w-4 h-4" />
                      Thu thập Voucher ngay
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
