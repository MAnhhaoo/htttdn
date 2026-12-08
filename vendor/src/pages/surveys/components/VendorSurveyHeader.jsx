import { ClipboardList, Plus, ShieldCheck } from 'lucide-react';

export default function VendorSurveyHeader({
  activeTab,
  surveysCount,
  adminInboxCount,
  hasSelectedSurvey,
  onSelectList,
  onSelectCreate,
  onSelectFromAdmin,
  onSelectResults,
}) {
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <ClipboardList className="w-6 h-6" />
            </span>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Khảo sát Khách hàng &amp; BQT
            </h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Khảo sát ý kiến người mua tại gian hàng &amp; tiếp nhận khảo sát đối tác từ Ban Quản Trị MIVA.
          </p>
        </div>

        {activeTab !== 'create' && (
          <button
            type="button"
            onClick={onSelectCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-sm hover:shadow transition-all self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tạo khảo sát mới
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={onSelectList}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
            activeTab === 'list'
              ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          Khảo sát của Shop ({surveysCount})
        </button>
        {activeTab === 'create' && (
          <button
            type="button"
            onClick={onSelectCreate}
            className="pb-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400"
          >
            Tạo khảo sát mới
          </button>
        )}
        <button
          type="button"
          onClick={onSelectFromAdmin}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'from_admin'
              ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Khảo sát từ Ban Quản Trị ({adminInboxCount})
        </button>
        {hasSelectedSurvey && (
          <button
            type="button"
            onClick={onSelectResults}
            className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
              activeTab === 'results'
                ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Kết quả &amp; Thống kê
          </button>
        )}
      </div>
    </>
  );
}
