import { useState, useMemo } from 'react';
import { Table2, Search } from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatVND } from '../../../utils/formatHelpers';

export default function AnalyticsPeriodTables({ selectedYear, statisticsTables, lockedMode }) {
  const [statsTab, setStatsTab] = useState(lockedMode === 'employee' ? 'employee' : 'month'); // 'month' | 'quarter' | 'year' | 'employee' | 'product'
  const [statsQuickFilter, setStatsQuickFilter] = useState('');
  const effectiveTab = lockedMode === 'employee' ? 'employee' : statsTab;

  const filteredEmployeesStats = useMemo(() => {
    const list = statisticsTables?.byEmployee || [];
    const q = statsQuickFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (e) =>
        (e.fullName || '').toLowerCase().includes(q) ||
        (e.employeeCode || '').toLowerCase().includes(q) ||
        (e.department || '').toLowerCase().includes(q),
    );
  }, [statisticsTables?.byEmployee, statsQuickFilter]);

  const filteredProductsStats = useMemo(() => {
    const list = statisticsTables?.byProduct || [];
    const q = statsQuickFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        (p.productName || '').toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q) ||
        (p.vendorName || '').toLowerCase().includes(q),
    );
  }, [statisticsTables?.byProduct, statsQuickFilter]);

  const timeRowsForCurrentTab = useMemo(() => {
    if (effectiveTab === 'month') return statisticsTables?.byMonth || [];
    if (effectiveTab === 'quarter') return statisticsTables?.byQuarter || [];
    if (effectiveTab === 'year') return statisticsTables?.byYear || [];
    return [];
  }, [effectiveTab, statisticsTables]);

  const timeTableTotals = useMemo(
    () =>
      timeRowsForCurrentTab.reduce(
        (acc, r) => {
          acc.totalOrders += Number(r.totalOrders || 0);
          acc.completedOrders += Number(r.completedOrders || 0);
          acc.cancelledOrders += Number(r.cancelledOrders || 0);
          acc.subtotalAmount += Number(r.subtotalAmount || 0);
          acc.discountAmount += Number(r.discountAmount || 0);
          acc.allOrdersAmount += Number(r.allOrdersAmount ?? r.totalAmount ?? 0);
          acc.completedAmount += Number(r.completedAmount ?? r.totalAmount ?? 0);
          return acc;
        },
        {
          totalOrders: 0,
          completedOrders: 0,
          cancelledOrders: 0,
          subtotalAmount: 0,
          discountAmount: 0,
          allOrdersAmount: 0,
          completedAmount: 0,
        },
      ),
    [timeRowsForCurrentTab],
  );

  const employeeTableTotals = useMemo(
    () =>
      filteredEmployeesStats.reduce(
        (acc, r) => {
          acc.totalOrders += Number(r.totalOrders || 0);
          acc.completedOrders += Number(r.completedOrders || 0);
          acc.cancelledOrders += Number(r.cancelledOrders || 0);
          acc.discountAmount += Number(r.discountAmount || 0);
          acc.totalOrderAmount += Number(r.totalOrderAmount ?? r.totalAmount ?? 0);
          acc.completedAmount += Number(r.completedAmount || 0);
          return acc;
        },
        {
          totalOrders: 0,
          completedOrders: 0,
          cancelledOrders: 0,
          discountAmount: 0,
          totalOrderAmount: 0,
          completedAmount: 0,
        },
      ),
    [filteredEmployeesStats],
  );

  const productTableTotals = useMemo(
    () =>
      filteredProductsStats.reduce(
        (acc, r) => {
          acc.orderCount += Number(r.orderCount || 0);
          acc.allQuantity += Number(r.allQuantity ?? r.totalQuantity ?? 0);
          acc.totalQuantity += Number(r.totalQuantity || 0);
          acc.allGrossAmount += Number(r.allGrossAmount ?? r.totalLineAmount ?? 0);
          acc.netAmount += Number(r.netAmount ?? r.grossAmount ?? r.completedLineAmount ?? 0);
          return acc;
        },
        {
          orderCount: 0,
          allQuantity: 0,
          totalQuantity: 0,
          allGrossAmount: 0,
          netAmount: 0,
        },
      ),
    [filteredProductsStats],
  );

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/40">
        <div className="flex items-center gap-2 shrink-0">
          <Table2 className="w-5 h-5 text-[#1A3A2C] dark:text-[#DEC47E] shrink-0" />
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
            {lockedMode === 'employee'
              ? `Thống kê hóa đơn theo Nhân viên phụ trách (${statisticsTables?.byEmployee?.length || 0})`
              : 'Bảng Thống Kê Tổng Tiền Hóa Đơn Theo Thời Gian'}
          </h3>
        </div>

        {/* Tabs Selector */}
        {lockedMode !== 'employee' && (
          <div className="flex flex-nowrap items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl overflow-x-auto w-fit max-w-full">
            {(lockedMode === 'time'
              ? [
                  { id: 'month', label: `Theo Tháng (${selectedYear})` },
                  { id: 'quarter', label: `Theo Quý (${selectedYear})` },
                  { id: 'year', label: 'Theo Năm / Các năm' },
                ]
              : [
                  { id: 'month', label: `Theo Tháng (${selectedYear})` },
                  { id: 'quarter', label: `Theo Quý (${selectedYear})` },
                  { id: 'year', label: 'Theo Năm / Các năm' },
                  { id: 'employee', label: `Theo Nhân viên (${statisticsTables?.byEmployee?.length || 0})` },
                  { id: 'product', label: `Theo Sản phẩm (${statisticsTables?.byProduct?.length || 0})` },
                ]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatsTab(tab.id);
                  setStatsQuickFilter('');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveTab === tab.id
                    ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Sub-toolbar for quick client-side filter when on Employee or Product tab */}
      {(effectiveTab === 'employee' || effectiveTab === 'product') && (
        <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {effectiveTab === 'employee' ? (
              <span>
                Thống kê tổng tiền hóa đơn theo từng <strong>Nhân viên phụ trách</strong> (mỗi hóa đơn tính 1 lần/NV).
              </span>
            ) : (
              <span>
                Thống kê tổng thành tiền và số lượng bán theo từng <strong>Sản phẩm</strong>.
              </span>
            )}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={statsQuickFilter}
              onChange={(e) => setStatsQuickFilter(e.target.value)}
              placeholder={
                effectiveTab === 'employee'
                  ? 'Lọc nhanh tên NV, mã NV, phòng ban...'
                  : 'Lọc nhanh tên SP, loại sản phẩm, gian hàng...'
              }
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>
      )}

      {/* Table Content */}
      <div className="overflow-x-auto">
        {(effectiveTab === 'month' || effectiveTab === 'quarter' || effectiveTab === 'year') && (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">
                  {effectiveTab === 'month'
                    ? `Tháng (Năm ${selectedYear})`
                    : effectiveTab === 'quarter'
                    ? `Quý (Năm ${selectedYear})`
                    : 'Năm'}
                </th>
                <th className="px-4 py-3 text-center">Tổng số HĐ</th>
                <th className="px-4 py-3 text-center">HĐ Hoàn tất</th>
                <th className="px-4 py-3 text-center">HĐ Đã hủy</th>
                <th className="px-4 py-3 text-right">Tổng Tạm tính</th>
                <th className="px-4 py-3 text-right">Giảm giá KM (Voucher)</th>
                <th className="px-4 py-3 text-right">Tổng tiền tất cả HĐ</th>
                <th className="px-4 py-3 text-right">Tổng tiền HĐ hoàn tất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {timeRowsForCurrentTab.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Chưa có dữ liệu thống kê cho kỳ đã chọn.
                  </td>
                </tr>
              ) : (
                timeRowsForCurrentTab.map((row, idx) => (
                  <tr key={row.month || row.quarter || row.year || row.key || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">
                      {row.label || row.period}
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-slate-700 dark:text-slate-200">
                      {Number(row.totalOrders || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-emerald-600">
                      {Number(row.completedOrders || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-rose-500">
                      {Number(row.cancelledOrders || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                      {formatVND(row.subtotalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-600 font-medium">
                      {Number(row.discountAmount) > 0 ? `-${formatVND(row.discountAmount)}` : formatVND(0)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                      {formatVND(row.allOrdersAmount ?? row.totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400">
                      {formatVND(row.completedAmount ?? row.totalAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {timeRowsForCurrentTab.length > 0 && (
              <tfoot className="bg-indigo-50/70 dark:bg-indigo-950/40 border-t-2 border-indigo-200 dark:border-indigo-800 font-bold text-slate-800 dark:text-slate-100">
                <tr>
                  <td className="px-4 py-3 uppercase text-indigo-700 dark:text-indigo-300">
                    {effectiveTab === 'month'
                      ? `TỔNG CỘNG 12 THÁNG (${selectedYear})`
                      : effectiveTab === 'quarter'
                      ? `TỔNG CỘNG 4 QUÝ (${selectedYear})`
                      : 'TỔNG CỘNG TẤT CẢ CÁC NĂM'}
                  </td>
                  <td className="px-4 py-3 text-center">{timeTableTotals.totalOrders.toLocaleString()}</td>
                  <td className="px-4 py-3 text-center text-emerald-600">{timeTableTotals.completedOrders.toLocaleString()}</td>
                  <td className="px-4 py-3 text-center text-rose-500">{timeTableTotals.cancelledOrders.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right">{formatVND(timeTableTotals.subtotalAmount)}</td>
                  <td className="px-4 py-3 text-right text-emerald-600">-{formatVND(timeTableTotals.discountAmount)}</td>
                  <td className="px-4 py-3 text-right">{formatVND(timeTableTotals.allOrdersAmount)}</td>
                  <td className="px-4 py-3 text-right text-indigo-600 dark:text-indigo-400 text-sm">
                    {formatVND(timeTableTotals.completedAmount)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        )}

        {effectiveTab === 'employee' && (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 w-12 text-center">STT</th>
                <th className="px-4 py-3">Nhân viên phụ trách</th>
                <th className="px-4 py-3">Phòng ban</th>
                <th className="px-4 py-3 text-center">Số HĐ phụ trách</th>
                <th className="px-4 py-3 text-center">HĐ Hoàn tất</th>
                <th className="px-4 py-3 text-center">HĐ Đã hủy</th>
                <th className="px-4 py-3 text-right">Tổng KM trên HĐ</th>
                <th className="px-4 py-3 text-right">Tổng tiền tất cả HĐ</th>
                <th className="px-4 py-3 text-right">Tổng tiền HĐ hoàn tất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredEmployeesStats.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Không tìm thấy nhân viên phù hợp trong bảng thống kê.
                  </td>
                </tr>
              ) : (
                filteredEmployeesStats.map((emp, idx) => (
                  <tr key={emp.employeeId || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800 dark:text-slate-100">{emp.fullName}</div>
                      <div className="text-[11px] font-mono text-slate-400">Mã NV: {emp.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className="text-[11px]">{emp.department}</Badge>
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-slate-700 dark:text-slate-200">
                      {Number(emp.totalOrders || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-emerald-600">
                      {Number(emp.completedOrders || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-rose-500">
                      {Number(emp.cancelledOrders || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-600">
                      {Number(emp.discountAmount) > 0 ? `-${formatVND(emp.discountAmount)}` : formatVND(0)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                      {formatVND(emp.totalOrderAmount ?? emp.totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400">
                      {formatVND(emp.completedAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredEmployeesStats.length > 0 && (
              <tfoot className="bg-indigo-50/70 dark:bg-indigo-950/40 border-t-2 border-indigo-200 dark:border-indigo-800 font-bold text-slate-800 dark:text-slate-100">
                <tr>
                  <td colSpan={3} className="px-4 py-3 uppercase text-indigo-700 dark:text-indigo-300">
                    TỔNG CỘNG ({filteredEmployeesStats.length} NHÂN VIÊN)
                  </td>
                  <td className="px-4 py-3 text-center">{employeeTableTotals.totalOrders.toLocaleString()}</td>
                  <td className="px-4 py-3 text-center text-emerald-600">{employeeTableTotals.completedOrders.toLocaleString()}</td>
                  <td className="px-4 py-3 text-center text-rose-500">{employeeTableTotals.cancelledOrders.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right text-emerald-600">-{formatVND(employeeTableTotals.discountAmount)}</td>
                  <td className="px-4 py-3 text-right">{formatVND(employeeTableTotals.totalOrderAmount)}</td>
                  <td className="px-4 py-3 text-right text-indigo-600 dark:text-indigo-400 text-sm">
                    {formatVND(employeeTableTotals.completedAmount)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        )}

        {effectiveTab === 'product' && (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 w-12 text-center">STT</th>
                <th className="px-4 py-3">Sản phẩm</th>
                <th className="px-4 py-3">Loại sản phẩm</th>
                <th className="px-4 py-3">Gian hàng (Vendor)</th>
                <th className="px-4 py-3 text-center">Số HĐ chứa SP</th>
                <th className="px-4 py-3 text-center">Tổng SL bán</th>
                <th className="px-4 py-3 text-right">Đơn giá TB</th>
                <th className="px-4 py-3 text-right">Tổng tiền tất cả HĐ</th>
                <th className="px-4 py-3 text-right">Tổng tiền HĐ hoàn tất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredProductsStats.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Không tìm thấy sản phẩm phù hợp trong bảng thống kê.
                  </td>
                </tr>
              ) : (
                filteredProductsStats.map((prod, idx) => (
                  <tr key={prod.productId || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100 max-w-xs truncate">
                      {prod.productName}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className="text-[11px]">{prod.categoryName}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{prod.vendorName}</td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-200">
                      {Number(prod.orderCount || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-[#2A5C4A] dark:text-[#6BB392]">
                      {Number(prod.totalQuantity || prod.allQuantity || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                      {formatVND(prod.unitPrice ?? prod.unitPriceAvg)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                      {formatVND(prod.allGrossAmount ?? prod.totalLineAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400">
                      {formatVND(prod.netAmount ?? prod.grossAmount ?? prod.completedLineAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredProductsStats.length > 0 && (
              <tfoot className="bg-indigo-50/70 dark:bg-indigo-950/40 border-t-2 border-indigo-200 dark:border-indigo-800 font-bold text-slate-800 dark:text-slate-100">
                <tr>
                  <td colSpan={4} className="px-4 py-3 uppercase text-indigo-700 dark:text-indigo-300">
                    TỔNG CỘNG ({filteredProductsStats.length} SẢN PHẨM)
                  </td>
                  <td className="px-4 py-3 text-center">{productTableTotals.orderCount.toLocaleString()} lượt HĐ</td>
                  <td className="px-4 py-3 text-center text-[#2A5C4A] dark:text-[#6BB392]">
                    {productTableTotals.totalQuantity.toLocaleString()} SP
                  </td>
                  <td className="px-4 py-3 text-right text-slate-400">—</td>
                  <td className="px-4 py-3 text-right">{formatVND(productTableTotals.allGrossAmount)}</td>
                  <td className="px-4 py-3 text-right text-indigo-600 dark:text-indigo-400 text-sm">
                    {formatVND(productTableTotals.netAmount)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>
    </div>
  );
}
