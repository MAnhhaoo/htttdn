import {
  ClipboardList,
  CheckCircle2,
  X,
  Send,
  Star,
  ShieldCheck,
  Clock,
  Loader2,
} from 'lucide-react';
import { Badge } from '../../../components/ui';

export default function VendorSurveyInboxTab({
  adminInbox,
  inboxLoading,
  inboxDetailLoading,
  activeInboxItem,
  vendorAnswers,
  inboxSubmitting,
  onOpenSurvey,
  onCloseSurvey,
  onUpdateAnswer,
  onSubmitSurvey,
}) {
  if (inboxLoading && adminInbox.length === 0 && !activeInboxItem) {
    return (
      <div className="py-16 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2 text-[#1A3A2C] dark:text-[#DEC47E]" />
        <p className="text-xs font-medium">Đang tải khảo sát từ Ban Quản Trị MIVA...</p>
      </div>
    );
  }

  if (adminInbox.length === 0 && !activeInboxItem) {
    return (
      <div className="py-16 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-400 shadow-xs">
        <ClipboardList className="w-10 h-10 mx-auto mb-2 opacity-30" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Hiện chưa có khảo sát nào từ Ban Quản Trị MIVA
        </p>
        <p className="text-xs text-slate-400 mt-1">
          Khi BQT gửi khảo sát dành cho Đối tác, danh sách sẽ hiển thị tại đây.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[9fr_12fr] gap-5 items-start">
      {/* MAIN: Danh sách khảo sát từ BQT */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <ShieldCheck className="w-4 h-4 text-[#1A3A2C] dark:text-[#DEC47E]" />
            Khảo sát từ BQT MIVA
          </div>
          <span className="text-[11px] text-slate-400 font-medium">
            {adminInbox.length} khảo sát
          </span>
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {adminInbox.map((item) => {
            const isSubmitted = item.status === 'submitted';
            const isSelected = activeInboxItem?.id === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onOpenSurvey(item.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start gap-2.5 ${
                    isSelected
                      ? 'bg-[#1A3A2C]/6 dark:bg-[#2A5C4A]/20'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1.5 ${
                      isSelected ? 'bg-[#1A3A2C] dark:bg-[#DEC47E]' : 'bg-transparent'
                    }`}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      {isSubmitted ? (
                        <Badge variant="success">
                          <CheckCircle2 className="w-3 h-3" /> Đã gửi phản hồi
                        </Badge>
                      ) : (
                        <Badge variant="warning">
                          <Clock className="w-3 h-3" /> Chờ thực hiện
                        </Badge>
                      )}
                      {item.createdAt && (
                        <span className="text-[10px] text-slate-400">
                          {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white line-clamp-2">
                      {item.survey?.title || 'Khảo sát Đối tác MIVA'}
                    </h3>
                    {item.survey?.description && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {item.survey.description}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* SUB: Biểu mẫu thực hiện / xem lại khảo sát BQT */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        {inboxDetailLoading ? (
          <div className="py-16 text-center text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2 text-[#1A3A2C] dark:text-[#DEC47E]" />
            <p className="text-xs font-medium">Đang tải nội dung khảo sát...</p>
          </div>
        ) : !activeInboxItem ? (
          <div className="p-12 text-center text-xs text-slate-400">
            <ShieldCheck className="w-9 h-9 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
            Chọn một khảo sát từ Ban Quản Trị bên trái để thực hiện hoặc xem lại phản hồi.
          </div>
        ) : (
          <div className="p-5 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="brand">
                    <ShieldCheck className="w-3 h-3" /> Ban Quản Trị MIVA
                  </Badge>
                  {activeInboxItem.status === 'submitted' && (
                    <Badge variant="success">
                      <CheckCircle2 className="w-3 h-3" /> Đã gửi phản hồi
                    </Badge>
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-2">
                  {activeInboxItem.survey?.title}
                </h2>
                {activeInboxItem.survey?.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {activeInboxItem.survey.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onCloseSurvey}
                className="shrink-0 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                title="Đóng biểu mẫu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={onSubmitSurvey} className="space-y-4">
              {activeInboxItem.survey?.questions?.map((q, idx) => {
                const ans = vendorAnswers[q.id] || {};
                const isReadonly = activeInboxItem.status === 'submitted';
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3"
                  >
                    <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white">
                      {idx + 1}. {q.question}{' '}
                      {q.required && <span className="text-rose-500">*</span>}
                    </div>
                    {q.type === 'rating' && (
                      <div className="flex gap-2">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            type="button"
                            key={star}
                            disabled={isReadonly}
                            onClick={() => onUpdateAnswer(q.id, { ratingValue: star })}
                            className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer disabled:cursor-default"
                          >
                            <Star
                              className={`w-6 h-6 ${
                                star <= (ans.ratingValue || 0)
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    )}
                    {q.type === 'single_choice' && (
                      <div className="space-y-2">
                        {q.options?.map((opt) => (
                          <label
                            key={opt.id}
                            className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                          >
                            <input
                              type="radio"
                              name={`q-${q.id}`}
                              disabled={isReadonly}
                              checked={ans.optionId === opt.id}
                              onChange={() => onUpdateAnswer(q.id, { optionId: opt.id })}
                            />
                            <span>{opt.content}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {q.type === 'multiple_choice' && (
                      <div className="space-y-2">
                        {q.options?.map((opt) => {
                          const checked = (ans.optionIds || []).includes(opt.id);
                          return (
                            <label
                              key={opt.id}
                              className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                disabled={isReadonly}
                                checked={checked}
                                onChange={() => {
                                  const curr = ans.optionIds || [];
                                  const next = checked
                                    ? curr.filter((id) => id !== opt.id)
                                    : [...curr, opt.id];
                                  onUpdateAnswer(q.id, { optionIds: next });
                                }}
                              />
                              <span>{opt.content}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                    {q.type === 'text' && (
                      <textarea
                        rows={3}
                        disabled={isReadonly}
                        value={ans.textAnswer || ''}
                        onChange={(e) => onUpdateAnswer(q.id, { textAnswer: e.target.value })}
                        placeholder="Nhập ý kiến đóng góp của Đối tác..."
                        className="w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-[#2A5C4A]"
                      />
                    )}
                  </div>
                );
              })}

              {activeInboxItem.status !== 'submitted' && (
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={inboxSubmitting}
                    className="px-5 py-2.5 bg-[#1A3A2C] hover:bg-[#2A5C4A] text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {inboxSubmitting ? 'Đang gửi...' : 'Gửi phản hồi tới Ban Quản Trị'}
                  </button>
                </div>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
