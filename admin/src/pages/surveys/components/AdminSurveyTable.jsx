import {
  CalendarPlus,
  ClipboardList,
  Search,
  Eye,
  BarChart3,
  Building2,
  User,
  Trash2,
} from 'lucide-react';

export default function AdminSurveyTable({
  surveys,
  loading,
  searchTerm,
  onSearchChange,
  targetFilter,
  onTargetFilterChange,
  statusFilter,
  onStatusFilterChange,
  onOpenResults,
  onPreview,
  onChangeStatus,
  onOpenExtend,
  onRequestDelete,
}) {
  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm kiếm theo tiêu đề..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#2A5C4A] text-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 font-medium">Đối tượng:</span>
            <select
              value={targetFilter}
              onChange={(e) => onTargetFilterChange(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <option value="all">Tất cả đối tượng</option>
              <option value="client">Khách hàng (Client)</option>
              <option value="vendor">Đối tác (Vendor)</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 font-medium">Trạng thái:</span>
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang diễn ra</option>
              <option value="draft">Bản nháp</option>
              <option value="closed">Đã đóng</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400">
            <div className="w-8 h-8 border-2 border-[#1A3A2C] dark:border-[#C9A84C] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-sm font-medium">Đang tải danh sách khảo sát...</p>
          </div>
        ) : surveys.length === 0 ? (
          <div className="py-16 text-center text-slate-400">
            <ClipboardList className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-base font-semibold text-slate-700 dark:text-slate-300">
              Không tìm thấy khảo sát nào
            </p>
            <p className="text-sm text-slate-500 mt-1">
              Tạo khảo sát để bắt đầu thu thập dữ liệu trải nghiệm.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-semibold text-xs uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-6 py-4">Tiêu đề khảo sát</th>
                  <th className="px-4 py-4">Đối tượng</th>
                  <th className="px-4 py-4">Người tạo</th>
                  <th className="px-4 py-4">Thời gian</th>
                  <th className="px-4 py-4">Trạng thái</th>
                  <th className="px-4 py-4 text-center">Phản hồi</th>
                  <th className="px-6 py-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {surveys.map((survey) => {
                  const isVendorTarget = survey.audienceType === 'all_vendors';
                  const isCreatedByAdmin = Boolean(survey.adminId) || survey.scope === 'platform';

                  return (
                    <tr
                      key={survey.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900 dark:text-white max-w-sm truncate">
                          {survey.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 line-clamp-1 max-w-sm">
                          {survey.description || 'Không có mô tả'}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        {isVendorTarget ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                            <Building2 className="w-3 h-3" /> Toàn bộ Vendor
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-[#EEF5F1] dark:bg-[#1A3A2C]/50 text-[#1A3A2C] dark:text-[#6BB392] border border-[#2A5C4A]/20 dark:border-[#2A5C4A]/50">
                            <User className="w-3 h-3" /> Khách hàng
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs">
                        {isCreatedByAdmin ? (
                          <span className="font-semibold text-[#1A3A2C] dark:text-[#DEC47E]">
                            MIVA Admin
                          </span>
                        ) : (
                          <span className="font-medium text-amber-600 dark:text-amber-400">
                            {survey.vendor?.storeName || 'Shop đối tác'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-500">
                        {survey.startDate
                          ? new Date(survey.startDate).toLocaleDateString('vi-VN')
                          : 'Bắt đầu ngay'}
                        {' → '}
                        {survey.endDate
                          ? new Date(survey.endDate).toLocaleDateString('vi-VN')
                          : 'Không giới hạn'}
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
                      <td className="px-4 py-4 text-center font-bold text-slate-700 dark:text-slate-300">
                        {survey._count?.responses || 0}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenResults(survey.id)}
                            className="p-1.5 rounded-lg text-[#1A3A2C] dark:text-[#DEC47E] hover:bg-[#EEF5F1] dark:hover:bg-[#1A3A2C]/50 transition-colors"
                            title="Xem thống kê kết quả"
                          >
                            <BarChart3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPreview(survey)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Xem trước câu hỏi"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {survey.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => onChangeStatus(survey.id, 'active')}
                              className="px-2.5 py-1 text-xs font-semibold bg-[#1A3A2C] hover:bg-[#2A5C4A] text-white rounded-lg shadow-sm transition-colors"
                              title="Kích hoạt và gửi thông báo"
                            >
                              Kích hoạt
                            </button>
                          )}
                          {survey.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => onChangeStatus(survey.id, 'closed')}
                              className="px-2.5 py-1 text-xs font-semibold bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-lg hover:bg-rose-100"
                              title="Đóng khảo sát"
                            >
                              Đóng
                            </button>
                          )}
                          {(survey.status === 'closed' ||
                            (survey.endDate && new Date(survey.endDate) < new Date())) && (
                            <button
                              type="button"
                              onClick={() => onOpenExtend(survey)}
                              className="px-2.5 py-1 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white rounded-lg shadow-sm flex items-center gap-1 transition-colors"
                              title="Khảo sát đã hết hạn / đã đóng - Bấm để gia hạn"
                            >
                              <CalendarPlus className="w-3.5 h-3.5" />
                              Gia hạn
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRequestDelete(survey)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            title="Xóa mềm khảo sát"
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
