import {
  ClipboardList,
  CheckCircle2,
  X,
  Send,
  Star,
  ShieldCheck,
  Loader2,
} from 'lucide-react';

export default function VendorSurveyInboxTab({
  adminInbox,
  inboxLoading,
  activeInboxItem,
  vendorAnswers,
  inboxSubmitting,
  onOpenSurvey,
  onCloseSurvey,
  onUpdateAnswer,
  onSubmitSurvey,
}) {
  return (
    <div className="space-y-6">
      {activeInboxItem ? (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300">
                <ShieldCheck className="w-3.5 h-3.5" /> Ban Quản Trị MIVA
              </span>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-2">
                {activeInboxItem.survey?.title}
              </h2>
              {activeInboxItem.survey?.description && (
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {activeInboxItem.survey.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onCloseSurvey}
              className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Quay lại danh sách
            </button>
          </div>

          <form onSubmit={onSubmitSurvey} className="space-y-5">
            {activeInboxItem.survey?.questions?.map((q, idx) => {
              const ans = vendorAnswers[q.id] || {};
              const isReadonly = activeInboxItem.status === 'submitted';
              return (
                <div
                  key={q.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3"
                >
                  <div className="font-semibold text-sm text-slate-900 dark:text-white">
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
                          aria-label={`${star} sao`}
                          aria-pressed={star === (ans.ratingValue || 0)}
                          onClick={() => onUpdateAnswer(q.id, { ratingValue: star })}
                          className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer disabled:cursor-default"
                        >
                          <Star
                            className={`w-7 h-7 ${
                              star <= (ans.ratingValue || 0)
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300 dark:text-slate-600'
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
                          className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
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
                            className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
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
                      className="w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500"
                    />
                  )}
                </div>
              );
            })}

            {activeInboxItem.status !== 'submitted' && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={inboxSubmitting}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {inboxSubmitting ? 'Đang gửi...' : 'Gửi phản hồi tới Ban Quản Trị'}
                </button>
              </div>
            )}
          </form>
        </div>
      ) : inboxLoading ? (
        <div className="py-16 text-center text-slate-500 dark:text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin text-indigo-600 dark:text-indigo-400 mx-auto mb-2" />
          <p className="text-sm font-medium">Đang tải khảo sát từ Ban Quản Trị MIVA...</p>
        </div>
      ) : adminInbox.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
          <ClipboardList className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm font-medium">
            Hiện chưa có khảo sát nào từ Ban Quản Trị MIVA
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {adminInbox.map((item) => {
            const isSubmitted = item.status === 'submitted';
            return (
              <div
                key={item.id}
                className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300">
                      <ShieldCheck className="w-3.5 h-3.5" /> Ban Quản Trị MIVA
                    </span>
                    {isSubmitted && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đã gửi phản hồi
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white mt-1.5">
                    {item.survey?.title || 'Khảo sát Đối tác MIVA'}
                  </h3>
                  {item.survey?.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.survey.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSurvey(item.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer shrink-0 self-start sm:self-auto ${
                    isSubmitted
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
                  }`}
                >
                  {isSubmitted ? 'Xem lại phản hồi' : 'Thực hiện khảo sát'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
