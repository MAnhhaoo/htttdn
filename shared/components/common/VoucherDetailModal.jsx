import { useEffect, useState } from 'react';
import { Loader2, Ticket, Package, ReceiptText, Calendar, Sparkles } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { formatCurrency, formatDate } from '../../utils/formatHelpers';

export function VoucherDetailModal({ isOpen, onClose, voucher, fetchUsageFn }) {
  const [loading, setLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !voucher?.id || !fetchUsageFn) return;
    let active = true;
    setLoading(true);
    setError('');
    fetchUsageFn(voucher.id)
      .then((res) => {
        if (!active) return;
        setDetailData(res?.data ?? res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.response?.data?.message || 'Không tải được chi tiết voucher');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, voucher?.id, fetchUsageFn]);

  if (!voucher) return null;

  const fullVoucher = detailData?.voucher || voucher;
  const usages = detailData?.usages || [];
  const summary = detailData?.summary || { totalUsed: voucher.usedQuantity || 0, totalDiscountGiven: 0 };
  const productDetails = (fullVoucher.details || []).filter((d) => d.product);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Chi tiết Voucher: ${fullVoucher.code}`}
      maxWidth="max-w-3xl"
      footer={
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin mr-2" />
          Đang tải chi tiết voucher...
        </div>
      ) : error ? (
        <div className="p-4 rounded-lg bg-rose-50 text-rose-700 text-sm">{error}</div>
      ) : (
        <div className="space-y-5">
          {/* Header summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Ticket className="w-3.5 h-3.5" /> Mức giảm & Điều kiện
              </div>
              <div className="text-lg font-bold text-[#1A3A2C] dark:text-[#DEC47E] mt-1">
                {fullVoucher.discountType === 'percentage'
                  ? `${fullVoucher.discountValue}%`
                  : formatCurrency(fullVoucher.discountValue)}
              </div>
              <div className="text-xs text-slate-500 mt-1 space-y-0.5">
                <div>Đơn tối thiểu: {fullVoucher.minOrderAmount ? formatCurrency(fullVoucher.minOrderAmount) : 'Không giới hạn'}</div>
                {fullVoucher.maxDiscountAmount && (
                  <div>Giảm tối đa: {formatCurrency(fullVoucher.maxDiscountAmount)}</div>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <ReceiptText className="w-3.5 h-3.5" /> Lượt sử dụng & Tổng giảm
              </div>
              <div className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-1">
                {fullVoucher.usedQuantity || 0} / {fullVoucher.quantity} lượt
              </div>
              <div className="text-xs text-slate-500 mt-1 space-y-0.5">
                <div>Mỗi khách: tối đa {fullVoucher.perUserLimit || 1} lượt</div>
                <div>Tổng tiền đã giảm: <strong className="text-emerald-600">{formatCurrency(summary.totalDiscountGiven)}</strong></div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Thời hạn & Chương trình
              </div>
              <div className="text-xs font-medium text-slate-700 dark:text-slate-200 mt-1">
                {formatDate(fullVoucher.startDate)} → {formatDate(fullVoucher.endDate)}
              </div>
              {fullVoucher.campaign ? (
                <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                  <Sparkles className="w-3 h-3" />
                  [{fullVoucher.campaign.year}] {fullVoucher.campaign.name}
                </div>
              ) : (
                <div className="text-xs text-slate-400 mt-1">Voucher độc lập</div>
              )}
            </div>
          </div>

          {/* Applicable Products */}
          <div>
            <h4 className="text-xs font-semibold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
              <Package className="w-4 h-4" />
              Sản phẩm áp dụng ({productDetails.length > 0 ? `${productDetails.length} sản phẩm` : 'Toàn sàn'})
            </h4>
            {productDetails.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg">
                Áp dụng cho tất cả sản phẩm trên sàn MIVA.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                {productDetails.map((d) => (
                  <span
                    key={d.id || d.productId}
                    className="px-2.5 py-1 rounded-full text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    {d.product?.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Usage History Table */}
          <div>
            <h4 className="text-xs font-semibold uppercase text-slate-500 mb-2">
              Lịch sử áp dụng trên Hóa đơn ({usages.length})
            </h4>
            {usages.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-lg text-center">
                Chưa có đơn hàng nào sử dụng mã giảm giá này.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg max-h-56">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Mã đơn</th>
                      <th className="px-3 py-2">Khách hàng</th>
                      <th className="px-3 py-2 text-right">Đã giảm</th>
                      <th className="px-3 py-2 text-right">Tổng đơn</th>
                      <th className="px-3 py-2">Trạng thái</th>
                      <th className="px-3 py-2">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {usages.map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2 font-mono font-semibold text-blue-600">
                          #{u.orderCode || u.orderId?.slice(0, 8)}
                        </td>
                        <td className="px-3 py-2">{u.customerName}</td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-600">
                          -{formatCurrency(u.discountAmount)}
                        </td>
                        <td className="px-3 py-2 text-right">{formatCurrency(u.orderTotal)}</td>
                        <td className="px-3 py-2">
                          <Badge variant={u.reversedAt ? 'warning' : 'success'}>
                            {u.reversedAt ? 'Đã hoàn lượt' : u.orderStatus || 'Đã áp dụng'}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-slate-400">{formatDate(u.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export default VoucherDetailModal;
