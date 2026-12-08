import { useState } from 'react';
import { Ban, AlertTriangle } from 'lucide-react';
import { Button, Modal } from '../../../components/ui';
import { formatShortOrderCode } from '../../../utils/formatHelpers';

const CANCEL_REASONS = [
  'Hết hàng tồn kho tại cửa hàng',
  'Sản phẩm bị lỗi hỏng khi kiểm tra',
  'Không kịp đóng gói trước thời hạn bàn giao',
  'Không liên hệ được bưu tá / Sự cố kho bãi',
  'Khác',
];

function CancelVendorOrderModalContent({
  vendorOrder,
  onClose,
  onConfirm,
  loading = false,
}) {
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [cancelNote, setCancelNote] = useState('');
  const [noteError, setNoteError] = useState('');

  const isOtherReason = cancelReason === 'Khác';

  const handleConfirm = () => {
    const trimmed = cancelNote.trim();
    if (isOtherReason && !trimmed) {
      setNoteError('Vui lòng nhập lý do hủy chi tiết khi chọn mục "Khác".');
      return;
    }
    setNoteError('');
    const fullNote = `${cancelReason}${trimmed ? `: ${trimmed}` : ''}`;
    onConfirm(fullNote);
  };

  return (
    <Modal
      isOpen
      onClose={() => !loading && onClose()}
      title={`Hủy Đơn Hàng #${formatShortOrderCode(vendorOrder.orderCode || vendorOrder.id)}`}
      maxWidth="max-w-md"
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Quay lại
          </Button>
          <Button
            variant="danger"
            onClick={handleConfirm}
            disabled={loading}
            className="flex items-center gap-1.5"
          >
            <Ban className="w-4 h-4" />
            {loading ? 'Đang hủy...' : 'Xác nhận hủy kiện'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            Khi hủy kiện hàng này, số lượng tồn kho của các sản phẩm bên trong sẽ được tự động cộng trả lại kho của shop.
          </span>
        </div>

        <div>
          <label
            htmlFor="cancel-vendor-order-reason"
            className="font-semibold text-slate-700 dark:text-slate-300 block mb-1"
          >
            Lý do hủy kiện hàng:
          </label>
          <select
            id="cancel-vendor-order-reason"
            value={cancelReason}
            onChange={(e) => {
              setCancelReason(e.target.value);
              if (noteError) setNoteError('');
            }}
            disabled={loading}
            className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {CANCEL_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {reason === 'Khác' ? 'Khác (nhập chi tiết bên dưới)' : reason}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="cancel-vendor-order-note"
            className="font-semibold text-slate-700 dark:text-slate-300 block mb-1"
          >
            {isOtherReason ? (
              <>
                Lý do cụ thể <span className="text-rose-500">*</span>:
              </>
            ) : (
              'Ghi chú bổ sung (tùy chọn):'
            )}
          </label>
          <textarea
            id="cancel-vendor-order-note"
            rows={3}
            value={cancelNote}
            required={isOtherReason}
            aria-invalid={Boolean(noteError)}
            onChange={(e) => {
              setCancelNote(e.target.value);
              if (noteError) setNoteError('');
            }}
            disabled={loading}
            placeholder={
              isOtherReason
                ? 'Vui lòng mô tả rõ lý do hủy kiện hàng...'
                : 'Nhập thông tin chi tiết giải trình cho Admin/Khách hàng...'
            }
            className={`w-full p-2.5 rounded-lg border bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 ${
              noteError
                ? 'border-rose-400 dark:border-rose-500 focus:ring-rose-500/20'
                : 'border-slate-300 dark:border-slate-700 focus:ring-indigo-500/20'
            }`}
          />
          {noteError && (
            <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
              {noteError}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default function CancelVendorOrderModal({
  vendorOrder,
  isOpen,
  onClose,
  onConfirm,
  loading = false,
}) {
  if (!isOpen || !vendorOrder) return null;
  return (
    <CancelVendorOrderModalContent
      key={vendorOrder.id}
      vendorOrder={vendorOrder}
      onClose={onClose}
      onConfirm={onConfirm}
      loading={loading}
    />
  );
}
