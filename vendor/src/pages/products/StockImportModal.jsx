import { useState, useEffect, useCallback } from 'react';
import { PackagePlus, History, Loader2, ArrowUpCircle, ArrowDownCircle } from 'lucide-react';
import { Modal, Button, Input, Select, Badge, useToast } from '../../components/ui';
import { productService } from '../../services/productService';
import { formatDate } from '../../utils/formatHelpers';

const MOVEMENT_LABELS = {
  import: { label: 'Nhập kho', variant: 'success' },
  sale: { label: 'Xuất bán', variant: 'info' },
  return_restock: { label: 'Hoàn kho (Hủy đơn)', variant: 'warning' },
  adjustment: { label: 'Điều chỉnh', variant: 'default' },
};

function StockImportModalContent({ onClose, product, onUpdated }) {
  const { toast } = useToast();
  const productId = product.id;
  const [tab, setTab] = useState('import'); // 'import' | 'history'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [historyData, setHistoryData] = useState(null);

  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [moveType, setMoveType] = useState('import');
  const [quantityChange, setQuantityChange] = useState('10');
  const [note, setNote] = useState('');

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await productService.getStockHistory(productId);
      setHistoryData(data);
      if (data?.variants?.length) {
        setSelectedVariantId((prev) => prev || data.variants[0].id);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không tải được dữ liệu tồn kho');
    } finally {
      setLoading(false);
    }
  }, [productId, toast]);

  useEffect(() => {
    let active = true;
    productService
      .getStockHistory(productId)
      .then((data) => {
        if (!active) return;
        setHistoryData(data);
        if (data?.variants?.length) {
          setSelectedVariantId((prev) => prev || data.variants[0].id);
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err?.response?.data?.message || 'Không tải được dữ liệu tồn kho');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId, toast]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedVariantId) {
      toast.error('Vui lòng chọn biến thể màu/size');
      return;
    }
    const qty = Number(quantityChange);
    if (!Number.isInteger(qty) || qty === 0) {
      toast.error('Số lượng phải là số nguyên khác 0');
      return;
    }
    if (moveType === 'import' && qty < 0) {
      toast.error('Nhập kho yêu cầu số lượng dương (> 0)');
      return;
    }

    try {
      setSaving(true);
      await productService.adjustVariantStock(selectedVariantId, {
        type: moveType,
        quantityChange: qty,
        note: note.trim() || undefined,
      });
      toast.success(moveType === 'import' ? `Đã nhập thêm +${qty} sản phẩm vào kho` : 'Đã cập nhật điều chỉnh tồn kho');
      setNote('');
      await loadHistory();
      onUpdated?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Cập nhật tồn kho thất bại');
    } finally {
      setSaving(false);
    }
  };

  const variants = historyData?.variants || [];
  const movements = historyData?.movements || [];

  return (
    <Modal
      isOpen
      onClose={() => !saving && onClose()}
      title={`Nhập hàng & Nhật ký kho: ${product.name}`}
      maxWidth="max-w-3xl"
      footer={
        <Button variant="outline" onClick={onClose} disabled={saving}>
          Đóng
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              tab === 'import'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <PackagePlus className="w-4 h-4" />
            Nhập kho / Điều chỉnh
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              tab === 'history'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <History className="w-4 h-4" />
            Lịch sử nhập/xuất ({movements.length})
          </button>
          <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
            Tổng tồn hiện tại:{' '}
            <strong className="text-slate-800 dark:text-slate-100">
              {historyData?.totalStock ?? product.totalStock ?? 0}
            </strong>
          </span>
        </div>

        {loading && !historyData ? (
          <div className="py-12 flex items-center justify-center text-slate-500 dark:text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mr-2 text-indigo-600 dark:text-indigo-400" /> Đang tải biến thể...
          </div>
        ) : tab === 'import' ? (
          variants.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 space-y-1.5">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Sản phẩm chưa có biến thể màu sắc / kích cỡ
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Vui lòng chỉnh sửa sản phẩm để thêm ít nhất 1 biến thể trước khi thực hiện nhập kho.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Chọn biến thể (Màu / Size) *"
                  value={selectedVariantId}
                  onChange={(e) => setSelectedVariantId(e.target.value)}
                  options={variants.map((v) => ({
                    value: v.id,
                    label: `${v.color} — Size ${v.size} (Tồn hiện tại: ${v.stock})`,
                  }))}
                />
                <Select
                  label="Loại phiếu *"
                  value={moveType}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setMoveType(nextType);
                    if (nextType === 'import' && Number(quantityChange) <= 0) {
                      setQuantityChange('1');
                    }
                  }}
                  options={[
                    { value: 'import', label: 'Nhập hàng thêm (+)' },
                    { value: 'adjustment', label: 'Điều chỉnh kiểm kê (+/-)' },
                  ]}
                />
                <Input
                  label={moveType === 'import' ? 'Số lượng nhập thêm *' : 'Chênh lệch (+/-) *'}
                  type="number"
                  required
                  min={moveType === 'import' ? 1 : -100000}
                  value={quantityChange}
                  onChange={(e) => setQuantityChange(e.target.value)}
                />
                <Input
                  label="Ghi chú phiếu kho"
                  placeholder="VD: Nhập lô hàng tháng 12 từ xưởng..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={saving || !variants.length} className="bg-indigo-600 hover:bg-indigo-700 text-white">
                  {saving && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
                  Xác nhận cập nhật kho
                </Button>
              </div>
            </form>
          )
        ) : movements.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Chưa có lịch sử nhập/xuất nào cho sản phẩm này.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80 border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 uppercase sticky top-0">
                <tr>
                  <th className="px-3 py-2">Thời gian</th>
                  <th className="px-3 py-2">Biến thể</th>
                  <th className="px-3 py-2">Loại</th>
                  <th className="px-3 py-2 text-right">Thay đổi</th>
                  <th className="px-3 py-2 text-right">Trước → Sau</th>
                  <th className="px-3 py-2">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.map((m) => {
                  const meta = MOVEMENT_LABELS[m.type] || { label: m.type, variant: 'default' };
                  const isPositive = m.quantityChange > 0;
                  return (
                    <tr key={m.id}>
                      <td className="px-3 py-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">{formatDate(m.createdAt)}</td>
                      <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">{m.color} / {m.size}</td>
                      <td className="px-3 py-2"><Badge variant={meta.variant}>{meta.label}</Badge></td>
                      <td className={`px-3 py-2 text-right font-bold ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        <span className="inline-flex items-center gap-0.5">
                          {isPositive ? <ArrowUpCircle className="w-3.5 h-3.5" /> : <ArrowDownCircle className="w-3.5 h-3.5" />}
                          {isPositive ? `+${m.quantityChange}` : m.quantityChange}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">
                        {m.previousStock} → <strong>{m.newStock}</strong>
                      </td>
                      <td className="px-3 py-2 text-slate-500 dark:text-slate-400 max-w-[200px] truncate">{m.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}

export default function StockImportModal({ isOpen, onClose, product, onUpdated }) {
  if (!isOpen || !product?.id) return null;
  return (
    <StockImportModalContent
      key={product.id}
      onClose={onClose}
      product={product}
      onUpdated={onUpdated}
    />
  );
}
