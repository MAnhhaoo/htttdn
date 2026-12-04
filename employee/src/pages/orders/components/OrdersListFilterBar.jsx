import {
  Package,
  Search,
  Send,
  AlertTriangle,
  Clock,
  UserCheck,
  RefreshCw,
} from 'lucide-react';

const STATUS_TABS = [
  { key: 'all', label: 'Tất cả đơn' },
  { key: 'pending', label: 'Chờ duyệt đơn' },
  { key: 'confirmed', label: 'Chờ chuyển Vendor' },
  { key: 'processing', label: 'Vendor đang xử lý' },
  { key: 'shipping', label: 'Bưu tá đang giao' },
  { key: 'completed', label: 'Giao hoàn tất' },
  { key: 'cancelled', label: 'Đã từ chối/hủy' },
];

export default function OrdersListFilterBar({
  pendingCount,
  confirmedCount,
  exceptionCount,
  slaWarningCount,
  totalValue,
  filteredCount,
  searchQuery,
  onSearchChange,
  onlyMyScope,
  onToggleMyScope,
  onlyMyAssigned,
  onToggleMyAssigned,
  onlyExceptions,
  onToggleExceptions,
  loading,
  onRefresh,
  currentTab,
  countsByStatus,
  totalItems,
  onSelectTab,
}) {
  return (
    <>
      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#131B17] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Cần xác nhận ngay</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-1">
            {pendingCount}
          </p>
          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-0.5">
            Quyền: Duyệt / Từ chối theo quy tắc
          </p>
        </div>

        <div className="bg-white dark:bg-[#131B17] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Chờ chuyển Vendor</span>
            <Send className="w-4 h-4 text-[#2A5C4A] dark:text-[#DEC47E]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-1">
            {confirmedCount}
          </p>
          <p className="text-[11px] text-[#2A5C4A] dark:text-[#8BBAA1] font-medium mt-0.5">
            Sẵn sàng bàn giao cho nhà cung cấp
          </p>
        </div>

        <div className="bg-white dark:bg-[#131B17] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Sự cố / Quá SLA &gt;6h</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-1">
            {exceptionCount + slaWarningCount}
          </p>
          <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium mt-0.5">
            {exceptionCount} sự cố • {slaWarningCount} đơn trễ SLA kho
          </p>
        </div>

        <div className="bg-white dark:bg-[#131B17] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Tổng giá trị đơn hiển thị</span>
            <Package className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-extrabold text-[#1A3A2C] dark:text-[#DEC47E] mt-1">
            {totalValue.toLocaleString()} đ
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {filteredCount} đơn hàng trong trang
          </p>
        </div>
      </div>

      {/* Scope and Filter bar */}
      <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm theo mã đơn (#...), tên khách, SĐT, hoặc sản phẩm..."
              className="w-full text-xs pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2A5C4A]/25 focus:border-[#2A5C4A] dark:focus:border-[#C9A84C]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <label className="flex items-center space-x-2 cursor-pointer bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 transition">
              <input
                type="checkbox"
                checked={onlyMyScope}
                onChange={(e) => onToggleMyScope(e.target.checked)}
                className="w-4 h-4 accent-[#1A3A2C] dark:accent-[#C9A84C] rounded border-slate-300 dark:border-slate-600 focus:ring-[#2A5C4A]"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Phạm vi (Đơn được phân công)
              </span>
            </label>

            <label className="flex items-center space-x-2 cursor-pointer bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 transition">
              <input
                type="checkbox"
                checked={onlyMyAssigned}
                onChange={(e) => onToggleMyAssigned(e.target.checked)}
                className="w-4 h-4 accent-[#1A3A2C] dark:accent-[#C9A84C] rounded border-slate-300 dark:border-slate-600 focus:ring-[#2A5C4A]"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#DEC47E]" />
                <span>Đơn của tôi</span>
              </span>
            </label>

            <button
              type="button"
              onClick={onToggleExceptions}
              className={`flex items-center space-x-1.5 px-3 py-2 rounded-xl font-semibold border transition cursor-pointer ${
                onlyExceptions
                  ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/40'
                  : 'bg-white dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Chỉ xem có sự cố</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              className="flex items-center space-x-1.5 px-3 py-2 rounded-xl font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Làm mới danh sách"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* Status Tabs */}
        <div className="flex items-center space-x-1 overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800">
          {STATUS_TABS.map((tab) => {
            const count = countsByStatus?.[tab.key] ?? (tab.key === 'all' ? totalItems : 0);
            const isActive = currentTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onSelectTab(tab.key)}
                className={`px-3 py-2 text-xs font-bold rounded-xl whitespace-nowrap transition flex items-center space-x-2 cursor-pointer ${
                  isActive
                    ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    isActive
                      ? 'bg-[#C9A84C]/25 text-[#DEC47E]'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
