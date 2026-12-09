import {
  ClipboardList,
  Search,
  BarChart3,
  Users,
  Trash2,
  Loader2,
} from 'lucide-react';
import { Badge, Button, Input } from '../../../components/ui';
import VendorSurveySubPanel from './VendorSurveySubPanel';
import { getAudienceLabel, getSurveyStatusMeta } from './surveyMeta';

const SURVEY_STATUS_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'active', label: 'Đang diễn ra' },
  { key: 'draft', label: 'Bản nháp' },
  { key: 'closed', label: 'Đã đóng' },
];

export default function VendorSurveyListTable({
  surveys,
  loading,
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  activeSurvey,
  onSelectSurvey,
  subResultsData,
  loadingSubResults,
  onCreateClick,
  onExtend,
  onOpenResults,
  onPreview,
  onChangeStatus,
  onRequestDelete,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[13fr_8fr] gap-5 items-start">
      {/* MAIN: Danh sách khảo sát của Shop (cột rộng) */}
      <div className="bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
              {SURVEY_STATUS_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onStatusFilterChange(tab.key)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.key
                      ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white font-semibold shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
              {surveys.length} khảo sát
            </span>
          </div>

          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Tìm kiếm theo tiêu đề hoặc mô tả khảo sát..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-9 focus:ring-[#2A5C4A] focus:border-[#2A5C4A]"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2 text-[#1A3A2C] dark:text-[#DEC47E]" />
            <p className="text-xs font-medium">Đang tải danh sách khảo sát...</p>
          </div>
        ) : surveys.length === 0 ? (
          <div className="py-16 px-4 text-center text-slate-400">
            <ClipboardList className="w-11 h-11 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Chưa có khảo sát nào phù hợp
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Tạo khảo sát đầu tiên để thu thập đánh giá từ khách hàng của gian hàng.
            </p>
            <Button
              size="sm"
              className="mt-4 bg-[#1A3A2C] hover:bg-[#2A5C4A] text-white"
              onClick={onCreateClick}
            >
              Tạo khảo sát ngay
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="px-3.5 py-2.5">Tiêu đề khảo sát</th>
                  <th className="px-3 py-2.5">Đối tượng &amp; Thời gian</th>
                  <th className="px-3 py-2.5">Trạng thái / Phản hồi</th>
                  <th className="px-3.5 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {surveys.map((survey) => {
                  const isSelected = activeSurvey?.id === survey.id;
                  const meta = getSurveyStatusMeta(survey);
                  const questionCount = survey.questions?.length || 0;
                  const responseCount = survey._count?.responses || 0;

                  return (
                    <tr
                      key={survey.id}
                      onClick={() => onSelectSurvey(survey.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#1A3A2C]/6 dark:bg-[#2A5C4A]/20'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-3.5 py-3 align-top">
                        <div className="flex items-start gap-2">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1.5 ${
                              isSelected ? 'bg-[#1A3A2C] dark:bg-[#DEC47E]' : 'bg-transparent'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-100 line-clamp-1 max-w-[260px]">
                              {survey.title}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 max-w-[260px]">
                              {questionCount > 0 ? `${questionCount} câu hỏi • ` : ''}
                              {survey.description || 'Không có mô tả'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <Users className="w-3 h-3 text-[#1A3A2C] dark:text-[#DEC47E]" />
                          {getAudienceLabel(survey.audienceType)}
                        </span>
                        <div className="text-[11px] text-slate-400 mt-1 whitespace-nowrap">
                          {survey.startDate
                            ? new Date(survey.startDate).toLocaleDateString('vi-VN')
                            : 'Ngay lập tức'}
                          {' → '}
                          {survey.endDate
                            ? new Date(survey.endDate).toLocaleDateString('vi-VN')
                            : 'Vô thời hạn'}
                          {meta.isExpired && (
                            <span className="ml-1 text-rose-500 font-semibold">(Quá hạn)</span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {responseCount} phản hồi
                          </span>
                        </div>
                      </td>

                      <td
                        className="px-3.5 py-3 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={BarChart3}
                            className="text-slate-400 hover:text-[#1A3A2C] dark:hover:text-[#DEC47E]"
                            onClick={() => onOpenResults(survey.id)}
                            title="Xem kết quả & thống kê chi tiết"
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            onClick={() => onRequestDelete(survey)}
                            title="Xóa mềm khảo sát"
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SUB: Chi tiết khảo sát đang chọn, danh sách câu hỏi & thống kê nhanh */}
      <VendorSurveySubPanel
        survey={activeSurvey}
        resultsData={subResultsData}
        loadingResults={loadingSubResults}
        onOpenResults={onOpenResults}
        onPreview={onPreview}
        onExtend={onExtend}
        onChangeStatus={onChangeStatus}
        onRequestDelete={onRequestDelete}
      />
    </div>
  );
}
