import {
  ClipboardList,
  Search,
  Eye,
  BarChart3,
  CalendarPlus,
  Users,
  Trash2,
} from 'lucide-react';

export default function VendorSurveyListTable({
  surveys,
  loading,
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  onCreateClick,
  onExtend,
  onOpenResults,
  onPreview,
  onChangeStatus,
  onRequestDelete,
}) {
  const trimmedSearch = (searchTerm || '').trim();
  const hasActiveFilter = Boolean(trimmedSearch) || statusFilter !== 'all';

  const filteredSurveys = surveys.filter((s) =>
    trimmedSearch ? (s.title || '').toLowerCase().includes(trimmedSearch.toLowerCase()) : true,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Tìm kiếm theo tiêu đề khảo sát..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Trạng thái:</span>
          <select
            aria-label="Lọc theo trạng thái khảo sát"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none text-slate-700 dark:text-slate-200 font-medium"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang diễn ra</option>
            <option value="draft">Bản nháp</option>
            <option value="closed">Đã đóng</option>
          </select>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-500 dark:text-slate-400">
            <div className="w-8 h-8 border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-sm font-medium">Đang tải danh sách khảo sát...</p>
          </div>
        ) : filteredSurveys.length === 0 ? (
          <div className="py-16 px-4 text-center text-slate-500 dark:text-slate-400">
            <ClipboardList className="w-12 h-12 mx-auto mb-3 opacity-30" />
            {hasActiveFilter ? (
              <>
                <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
                  Không tìm thấy khảo sát nào phù hợp
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Hãy thử từ khóa khác hoặc đặt lại bộ lọc trạng thái hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    if (statusFilter !== 'all') onStatusFilterChange('all');
                  }}
                  className="mt-4 px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Xóa bộ lọc
                </button>
              </>
            ) : (
              <>
                <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
                  Chưa có khảo sát nào
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Tạo khảo sát đầu tiên để thu thập đánh giá từ khách hàng.
                </p>
                <button
                  type="button"
                  onClick={onCreateClick}
                  className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 cursor-pointer"
                >
                  Tạo khảo sát ngay
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-semibold text-xs uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-6 py-4">Tiêu đề khảo sát</th>
                  <th className="px-4 py-4">Đối tượng nhận</th>
                  <th className="px-4 py-4">Thời gian</th>
                  <th className="px-4 py-4">Trạng thái</th>
                  <th className="px-4 py-4 text-center">Phản hồi</th>
                  <th className="px-6 py-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSurveys.map((survey) => {
                  const audienceLabel =
                    survey.audienceType === 'vendor_completed_buyers'
                      ? 'Khách hoàn thành đơn'
                      : 'Khách từng mua hàng';
                  const isExpired =
                    survey.endDate && new Date(survey.endDate) < new Date();

                  return (
                    <tr
                      key={survey.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900 dark:text-white max-w-sm truncate">
                          {survey.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1 max-w-sm">
                          {survey.description || 'Không có mô tả'}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          <Users className="w-3 h-3 text-indigo-500 dark:text-indigo-400" /> {audienceLabel}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
                        <div>
                          {survey.startDate
                            ? new Date(survey.startDate).toLocaleDateString('vi-VN')
                            : 'Ngay lập tức'}
                          {' → '}
                          {survey.endDate
                            ? new Date(survey.endDate).toLocaleDateString('vi-VN')
                            : 'Vô thời hạn'}
                        </div>
                        {isExpired && (
                          <span className="text-[10px] text-rose-500 dark:text-rose-400 font-semibold">
                            (Đã quá hạn)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        {survey.status === 'active' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                            Đang diễn ra
                          </span>
                        )}
                        {survey.status === 'draft' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                            Bản nháp
                          </span>
                        )}
                        {survey.status === 'closed' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                            Đã đóng
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-center font-semibold text-slate-700 dark:text-slate-300">
                        {survey._count?.responses || 0}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onExtend(survey)}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              isExpired
                                ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60'
                                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                            title="Gia hạn thời hạn khảo sát"
                            aria-label="Gia hạn thời hạn khảo sát"
                          >
                            <CalendarPlus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenResults(survey.id)}
                            className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                            title="Xem kết quả & thống kê"
                            aria-label="Xem kết quả & thống kê"
                          >
                            <BarChart3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPreview(survey)}
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Xem trước câu hỏi"
                            aria-label="Xem trước câu hỏi"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {survey.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => onChangeStatus(survey.id, 'active')}
                              className="px-2.5 py-1 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 shadow-sm cursor-pointer"
                              title="Kích hoạt và gửi thông báo cho khách"
                            >
                              Kích hoạt
                            </button>
                          )}
                          {survey.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => onChangeStatus(survey.id, 'closed')}
                              className="px-2.5 py-1 text-xs font-semibold bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer"
                              title="Đóng khảo sát"
                            >
                              Đóng
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRequestDelete(survey)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title="Xóa mềm khảo sát"
                            aria-label="Xóa mềm khảo sát"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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
    </div>
  );
}
