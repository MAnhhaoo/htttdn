import { Trash2, AlertTriangle, Loader2 } from 'lucide-react';
import { Button, Modal } from '../../../components/ui';

export default function VendorSurveyDeleteModal({
  survey,
  isDeleting,
  onClose,
  onConfirm,
}) {
  return (
    <Modal
      isOpen={Boolean(survey)}
      onClose={() => {
        if (!isDeleting) onClose();
      }}
      title="Xóa mềm khảo sát"
      maxWidth="max-w-lg"
      footer={
        <>
          <Button variant="secondary" disabled={isDeleting} onClick={onClose}>
            Hủy bỏ
          </Button>
          <Button
            variant="danger"
            icon={isDeleting ? Loader2 : Trash2}
            disabled={isDeleting}
            onClick={onConfirm}
            className={isDeleting ? '[&_svg]:animate-spin' : ''}
          >
            {isDeleting ? 'Đang xử lý...' : 'Xác nhận xóa mềm'}
          </Button>
        </>
      }
    >
      {survey && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60">
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              Bạn có chắc chắn muốn xóa mềm khảo sát{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                &ldquo;{survey.title}&rdquo;
              </span>
              ?
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
            <p>
              • Khảo sát sẽ được <strong className="text-slate-800 dark:text-slate-100">ẩn khỏi danh sách quản lý</strong> của gian hàng và ngưng tiếp nhận phản hồi mới.
            </p>
            <p>
              • Toàn bộ câu hỏi và <strong className="text-slate-800 dark:text-slate-100">lịch sử phản hồi đã thu thập trong cơ sở dữ liệu vẫn được giữ nguyên 100%</strong>.
            </p>
          </div>
        </div>
      )}
    </Modal>
  );
}
