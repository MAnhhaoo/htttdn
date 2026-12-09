import {
  ClipboardList,
  Users,
  Calendar,
  BarChart3,
  ArrowUpRight,
  CalendarPlus,
  Eye,
  Play,
  Square,
  Trash2,
  Loader2,
  Star,
  HelpCircle,
  Zap,
  MessageSquareText,
} from 'lucide-react';
import { Badge, Button } from '../../../components/ui';
import {
  formatSurveyDate,
  getAudienceLabel,
  getQuestionTypeLabel,
  getSurveyStatusMeta,
  getTriggerLabel,
} from './surveyMeta';

// Panel Sub: hiển thị chi tiết khảo sát đang chọn, danh sách câu hỏi, thống kê nhanh & nút thao tác
export default function VendorSurveySubPanel({
  survey,
  resultsData,
  loadingResults,
  onOpenResults,
  onPreview,
  onExtend,
  onChangeStatus,
  onRequestDelete,
}) {
  if (!survey) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-10 text-center text-xs text-slate-400">
        <ClipboardList className="w-9 h-9 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
        Chọn một khảo sát bên trái để xem chi tiết cấu hình, bộ câu hỏi và thống kê phản hồi.
      </div>
    );
  }

  const meta = getSurveyStatusMeta(survey);
  const questions = survey.questions || [];
  const requiredCount = questions.filter((q) => q.required).length;

  const summary = resultsData?.summary || null;
  const invitedCount = summary?.invitedCount ?? (survey._count?.responses || 0);
  const responseCount = summary?.responseCount ?? 0;
  const openedCount = summary?.openedCount ?? 0;
  const pendingCount = summary?.pendingCount ?? 0;
  const completionPct = summary
    ? Math.min(100, Math.round((summary.completionRate || 0) * 100))
    : 0;

  const resultQuestionsById = new Map(
    (resultsData?.questions || []).map((q) => [q.id, q]),
  );

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          <Badge variant={meta.variant}>{meta.label}</Badge>
          {meta.isExpired && survey.status !== 'closed' && (
            <Badge variant="error">Quá hạn</Badge>
          )}
        </div>
        <button
          type="button"
          onClick={() => onOpenResults(survey.id)}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          title="Xem báo cáo thống kê chi tiết"
        >
          <BarChart3 className="w-3.5 h-3.5 text-[#1A3A2C] dark:text-[#DEC47E]" />
          Thống kê
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 space-y-3.5 text-xs">
        {/* Title & Description */}
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
            {survey.title}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            {survey.description || 'Không có mô tả lời mời khảo sát.'}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EEF5F1] text-[#1A3A2C] dark:bg-[#1A3A2C]/45 dark:text-[#8BBAA1]">
              <Users className="w-3 h-3" />
              {getAudienceLabel(survey.audienceType)}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Zap className="w-3 h-3 text-amber-500" />
              {getTriggerLabel(survey.triggerType)}
            </span>
          </div>
        </div>

        {/* 2 Metric Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <BarChart3 className="w-3 h-3" /> Phản hồi
            </p>
            {loadingResults && !summary ? (
              <div className="flex items-center gap-1.5 text-slate-400 py-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải...
              </div>
            ) : (
              <>
                <p className="text-base font-bold text-[#1A3A2C] dark:text-[#DEC47E]">
                  {responseCount}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    / {invitedCount} lời mời
                  </span>
                </p>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1A3A2C] dark:bg-[#C9A84C] transition-all"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Hoàn thành:{' '}
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {completionPct}%
                  </span>
                  {' • '}Đã mở: {openedCount}
                  {pendingCount > 0 ? ` • Chờ: ${pendingCount}` : ''}
                </p>
              </>
            )}
          </div>

          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <HelpCircle className="w-3 h-3" /> Bộ câu hỏi
            </p>
            <p className="text-base font-bold text-slate-900 dark:text-white">
              {questions.length}{' '}
              <span className="text-xs font-normal text-slate-400">câu hỏi</span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Bắt buộc:{' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {requiredCount} câu
              </span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tùy chọn:{' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {Math.max(0, questions.length - requiredCount)} câu
              </span>
            </p>
          </div>
        </div>

        {/* Validity Period */}
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Thời hạn tiếp nhận
            </p>
            {survey.createdAt && (
              <span className="text-[11px] text-slate-400">
                Tạo: {formatSurveyDate(survey.createdAt, '—')}
              </span>
            )}
          </div>
          <p className="font-medium text-slate-700 dark:text-slate-200">
            {formatSurveyDate(survey.startDate, 'Ngay lập tức')} →{' '}
            {formatSurveyDate(survey.endDate, 'Vô thời hạn')}
          </p>
          {meta.isExpired && (
            <p className="text-[11px] font-semibold text-rose-500">
              Khảo sát đã quá hạn — có thể bấm Gia hạn để tiếp tục tiếp nhận phản hồi.
            </p>
          )}
        </div>

        {/* Sub-table / List of Questions */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Chi tiết câu hỏi &amp; kết quả nhanh ({questions.length})
            </p>
            <button
              type="button"
              onClick={() => onPreview(survey)}
              className="text-[11px] font-semibold text-[#1A3A2C] dark:text-[#DEC47E] hover:underline cursor-pointer"
            >
              Xem trước biểu mẫu
            </button>
          </div>

          {questions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-slate-400">
              Khảo sát chưa có câu hỏi nào.
            </div>
          ) : (
            <ol className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-100 dark:border-slate-800 max-h-64 overflow-y-auto custom-scrollbar">
              {questions.map((q, idx) => {
                const qStat = resultQuestionsById.get(q.id)?.result;
                const sortedOptions =
                  qStat?.options && qStat.options.length > 0
                    ? [...qStat.options].sort((a, b) => (b.count || 0) - (a.count || 0))
                    : null;

                return (
                  <li key={q.id || idx} className="p-3 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 text-[#1A3A2C] dark:text-[#DEC47E] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <p className="font-medium text-slate-800 dark:text-slate-100 leading-snug">
                          {q.question}
                          {q.required && <span className="text-rose-500 ml-0.5">*</span>}
                        </p>
                      </div>
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {getQuestionTypeLabel(q.type)}
                      </span>
                    </div>

                    {/* Quick stats / options preview */}
                    <div className="pl-7">
                      {q.type === 'rating' && qStat ? (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {Number(qStat.average || 0).toFixed(1)}/5
                          </span>
                          <span className="text-slate-400">
                            ({qStat.answeredCount || 0} lượt đánh giá)
                          </span>
                        </div>
                      ) : (q.type === 'single_choice' || q.type === 'multiple_choice') &&
                        sortedOptions ? (
                        <div className="space-y-1">
                          {sortedOptions.slice(0, 3).map((opt) => (
                            <div
                              key={opt.id || opt.content}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="text-slate-600 dark:text-slate-300 truncate">
                                • {opt.content}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] font-semibold text-[#1A3A2C] dark:text-[#8BBAA1]">
                                {opt.count} ({Number(opt.percentage || 0).toFixed(0)}%)
                              </span>
                            </div>
                          ))}
                          {sortedOptions.length > 3 && (
                            <p className="text-[10px] text-slate-400">
                              +{sortedOptions.length - 3} phương án khác
                            </p>
                          )}
                        </div>
                      ) : q.type === 'text' && qStat ? (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <MessageSquareText className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            {qStat.totalItems ?? qStat.list?.length ?? 0} câu trả lời tự luận
                          </span>
                        </div>
                      ) : q.options?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {q.options.slice(0, 4).map((opt, oIdx) => (
                            <span
                              key={opt.id || oIdx}
                              className="px-1.5 py-0.5 rounded bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 text-[10px] text-slate-600 dark:text-slate-300"
                            >
                              {typeof opt === 'string' ? opt : opt.content}
                            </span>
                          ))}
                          {q.options.length > 4 && (
                            <span className="text-[10px] text-slate-400 self-center">
                              +{q.options.length - 4}
                            </span>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 flex flex-wrap items-center gap-2">
        {survey.status === 'draft' && (
          <Button
            size="sm"
            icon={Play}
            className="bg-[#1A3A2C] hover:bg-[#2A5C4A] text-white"
            onClick={() => onChangeStatus(survey.id, 'active')}
          >
            Kích hoạt
          </Button>
        )}
        {survey.status === 'active' && (
          <Button
            size="sm"
            variant="outline"
            icon={Square}
            className="border-rose-200 text-rose-600 bg-rose-50 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400"
            onClick={() => onChangeStatus(survey.id, 'closed')}
          >
            Đóng
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          icon={CalendarPlus}
          className={
            meta.isExpired
              ? 'border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300'
              : ''
          }
          onClick={() => onExtend(survey)}
        >
          Gia hạn
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon={Eye}
          onClick={() => onPreview(survey)}
        >
          Xem trước
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={Trash2}
          className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 ml-auto"
          onClick={() => onRequestDelete(survey)}
        >
          Xóa mềm
        </Button>
      </div>
    </div>
  );
}
