import { useState, useEffect, useCallback } from 'react';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import {
  Users, UserPlus, Search,
  Lock, Unlock, Edit, CheckCircle,
  Clock, Briefcase, RefreshCw, Loader2,
  ShieldCheck, Bell,
} from 'lucide-react';
import { employeesApi } from '../../api';
import { Button, Input, Badge, PaginationFooter, useToast, useConfirm } from '../../components/ui';
import EmployeeFormModal from './EmployeeFormModal';
import AssignScheduleModal from './AssignScheduleModal';
import SendNotificationModal from './SendNotificationModal';

export default function EmployeeManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [employees, setEmployees] = useState([]);
  const [allActiveEmployees, setAllActiveEmployees] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [departments, setDepartments] = useState([]);

  const filterKey = `${debouncedSearch}|${departmentFilter}|${typeFilter}|${statusFilter}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    if (page !== 1) setPage(1);
  }

  const requestKey = `${page}|${filterKey}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [employeeToEdit, setEmployeeToEdit] = useState(null);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [employeeForSchedule, setEmployeeForSchedule] = useState(null);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [employeeForNotif, setEmployeeForNotif] = useState(null);

  const fetchEmployees = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const params = {
      page,
      itemPerPage: 10,
      ...(debouncedSearch ? { q: debouncedSearch } : {}),
      ...(departmentFilter ? { department: departmentFilter } : {}),
      ...(typeFilter ? { employmentType: typeFilter } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
    };

    employeesApi
      .getEmployees(params)
      .then((res) => {
        if (!active) return;
        if (res.data) {
          setEmployees(res.data.list || []);
          setTotalItems(res.data.totalItems || 0);
          setTotalPages(res.data.totalPages || 1);
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Không thể tải danh sách nhân viên');
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [page, debouncedSearch, departmentFilter, typeFilter, statusFilter, requestKey, toast]);

  useEffect(() => {
    let active = true;
    employeesApi
      .getDepartments()
      .then((res) => {
        if (active && res.data) {
          setDepartments(res.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Handle Save (Create or Update)
  const handleSaveEmployee = async (formData) => {
    if (employeeToEdit) {
      await employeesApi.updateEmployee(employeeToEdit.id, formData);
      toast.success('Đã cập nhật thông tin nhân viên');
    } else {
      await employeesApi.createEmployee(formData);
      toast.success('Đã tạo tài khoản nhân viên mới');
    }
    fetchEmployees();
  };

  // Toggle Lock/Unlock
  const handleToggleStatus = async (emp) => {
    const newStatus = emp.status === 'active' ? 'inactive' : 'active';
    const ok = await confirm(
      newStatus === 'inactive'
        ? `Bạn có chắc chắn muốn khóa tài khoản nhân viên "${emp.fullName}" (${emp.employeeCode})? Nhân viên sẽ không thể đăng nhập cho đến khi được mở khóa.`
        : `Bạn có chắc chắn muốn mở khóa tài khoản nhân viên "${emp.fullName}" (${emp.employeeCode})?`,
    );
    if (!ok) return;
    try {
      await employeesApi.updateStatus(emp.id, newStatus);
      toast.success(newStatus === 'active' ? 'Đã mở khóa nhân viên' : 'Đã khóa tài khoản nhân viên');
      fetchEmployees();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể cập nhật trạng thái nhân viên');
    }
  };

  const handleOpenNotifModal = useCallback(async (targetEmp = null) => {
    setEmployeeForNotif(targetEmp);
    setIsNotifOpen(true);
    try {
      const firstRes = await employeesApi.getEmployees({ page: 1, itemPerPage: 100, status: 'active' });
      const firstList = firstRes.data?.list || [];
      const pages = firstRes.data?.totalPages || 1;
      if (pages > 1) {
        const rest = await Promise.all(
          Array.from({ length: pages - 1 }, (_, idx) =>
            employeesApi
              .getEmployees({ page: idx + 2, itemPerPage: 100, status: 'active' })
              .then((r) => r.data?.list || [])
              .catch(() => []),
          ),
        );
        setAllActiveEmployees([...firstList, ...rest.flat()]);
      } else {
        setAllActiveEmployees(firstList);
      }
    } catch {
      // Fallback to active employees on current page if fetch fails
    }
  }, []);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            Quản Lý Nhân Viên (Employees)
            <Badge variant="outline" className="text-xs font-normal border-indigo-200 text-indigo-700 bg-indigo-50 dark:bg-indigo-950 dark:text-indigo-300">
              Admin Portal
            </Badge>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Tạo tài khoản, phân quyền thao tác đơn hàng, quản lý hợp đồng Full-time / Part-time &amp; lịch phân ca trực
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={fetchEmployees}
            className="flex items-center gap-2 text-slate-600 dark:text-slate-300 shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>

          <Button
            onClick={() => handleOpenNotifModal(null)}
            className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white shadow-md shadow-amber-200 dark:shadow-none"
          >
            <Bell className="w-4 h-4" />
            Gửi Thông Báo / Cảnh Báo
          </Button>

          <Button
            onClick={() => {
              setEmployeeToEdit(null);
              setIsFormOpen(true);
            }}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-200 dark:shadow-none"
          >
            <UserPlus className="w-4 h-4" />
            Thêm Nhân Viên
          </Button>
        </div>
      </div>

      {/* Stats Summary Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Tổng Nhân Viên',
            value: totalItems.toLocaleString(),
            sub: 'Tổng khớp bộ lọc hiện tại',
            icon: Users,
            color: 'text-indigo-600 dark:text-indigo-400',
            bg: 'bg-indigo-50 dark:bg-indigo-950/50',
          },
          {
            title: 'Đang Hoạt Động',
            value: employees.filter((e) => e.status === 'active').length.toString(),
            sub: `Trên trang ${page} (${employees.length} NV đang hiển thị)`,
            icon: CheckCircle,
            color: 'text-emerald-600 dark:text-emerald-400',
            bg: 'bg-emerald-50 dark:bg-emerald-950/50',
          },
          {
            title: 'Toàn Thời Gian',
            value: employees.filter((e) => e.employmentType === 'full_time').length.toString(),
            sub: `Trên trang ${page} • Hợp đồng chính thức`,
            icon: Briefcase,
            color: 'text-blue-600 dark:text-blue-400',
            bg: 'bg-blue-50 dark:bg-blue-950/50',
          },
          {
            title: 'Bán Thời Gian',
            value: employees.filter((e) => e.employmentType === 'part_time').length.toString(),
            sub: `Trên trang ${page} • Làm việc theo ca`,
            icon: Clock,
            color: 'text-amber-600 dark:text-amber-400',
            bg: 'bg-amber-50 dark:bg-amber-950/50',
          },
        ].map((item, idx) => (
          <div key={idx} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {item.title}
              </span>
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                {item.value}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">{item.sub}</p>
            </div>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.bg}`}>
              <item.icon className={`w-5 h-5 ${item.color}`} />
            </div>
          </div>
        ))}
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo Mã NV, Tên, Email, SĐT..."
            inputClassName="pl-9 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Department Filter */}
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">Tất cả phòng ban</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">Tất cả hình thức</option>
            <option value="full_time">Toàn thời gian (Full-time)</option>
            <option value="part_time">Bán thời gian (Part-time)</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Đã khóa</option>
          </select>
        </div>
      </div>

      {/* Employees Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {loading ? (
          <div className="h-64 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400" />
          </div>
        ) : employees.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-slate-400 text-sm">
            <Users className="w-12 h-12 mb-2 text-slate-300 stroke-1" />
            <p>Không tìm thấy nhân viên nào phù hợp tiêu chí lọc</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">Mã NV</th>
                  <th className="py-3 px-4">Nhân viên</th>
                  <th className="py-3 px-4">Phòng ban &amp; Vị trí</th>
                  <th className="py-3 px-4">Loại hợp đồng</th>
                  <th className="py-3 px-4">Ca làm việc</th>
                  <th className="py-3 px-4">Ngày vào làm</th>
                  <th className="py-3 px-4 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Phân quyền</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {employees.map((emp) => {
                  const perms = emp.permissions || {};
                  const activePermCount = Object.entries(perms).filter(
                    ([key, value]) => key !== 'schedule' && Boolean(value),
                  ).length;
                  const sch = perms.schedule || {};

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {emp.employeeCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-xs shrink-0 overflow-hidden">
                            {emp.avatarUrl ? (
                              <img src={emp.avatarUrl} alt={emp.fullName} className="w-full h-full object-cover" />
                            ) : (
                              emp.fullName?.[0]?.toUpperCase() || 'E'
                            )}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-800 dark:text-slate-100 block">
                              {emp.fullName}
                            </span>
                            <span className="text-slate-400 text-[11px] block">{emp.email}</span>
                            {emp.phone && <span className="text-slate-400 text-[10px] block">{emp.phone}</span>}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-700 dark:text-slate-300 block">
                          {emp.department}
                        </span>
                        <span className="text-slate-400 text-[11px] block">{emp.position}</span>
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant="outline"
                          className={
                            emp.employmentType === 'part_time'
                              ? 'border-amber-300 text-amber-700 bg-amber-50 dark:bg-amber-950/40'
                              : 'border-blue-300 text-blue-700 bg-blue-50 dark:bg-blue-950/40'
                          }
                        >
                          {emp.employmentType === 'part_time' ? 'Part-time' : 'Full-time'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        {sch.shiftStart ? (
                          <div className="font-mono text-[11px]">
                            <span className="text-indigo-600 dark:text-indigo-400 font-bold block">{sch.shiftName || 'Ca phân công'}</span>
                            <span className="text-slate-700 dark:text-slate-300">{sch.shiftStart} - {sch.shiftEnd}</span>
                            <span className="text-slate-400 ml-1">({sch.shiftHours || 8}h)</span>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400">
                            <span>08:30 - 16:30</span>
                            <span className="block text-[10px] italic text-slate-400">(Mặc định 8h)</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-600 dark:text-slate-300">
                        {emp.hireDate ? new Date(emp.hireDate).toLocaleDateString('vi-VN') : '---'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant={emp.status === 'active' ? 'success' : 'error'}>
                          {emp.status === 'active' ? 'Hoạt động' : 'Đã khóa'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant="outline" className="border-slate-200 text-slate-600 bg-slate-50 text-[10px]">
                          <ShieldCheck className="w-3 h-3 mr-1 text-emerald-600" />
                          {activePermCount} quyền
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEmployeeForSchedule(emp);
                              setIsScheduleOpen(true);
                            }}
                            title="Phân công lịch làm việc"
                            aria-label={`Phân công lịch làm việc cho ${emp.fullName}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Clock className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenNotifModal(emp)}
                            title="Gửi thông báo / Cảnh báo"
                            aria-label={`Gửi thông báo cho ${emp.fullName}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Bell className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEmployeeToEdit(emp);
                              setIsFormOpen(true);
                            }}
                            title="Chỉnh sửa thông tin"
                            aria-label={`Chỉnh sửa nhân viên ${emp.fullName}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Edit className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleStatus(emp)}
                            title={emp.status === 'active' ? 'Khóa nhân viên' : 'Mở khóa'}
                            aria-label={emp.status === 'active' ? `Khóa nhân viên ${emp.fullName}` : `Mở khóa nhân viên ${emp.fullName}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            {emp.status === 'active' ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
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

        <PaginationFooter
          page={page}
          totalPages={totalPages}
          totalItems={totalItems}
          onPageChange={setPage}
          itemLabel="nhân viên"
        />
      </div>

      {/* Form Modal */}
      {isFormOpen && (
        <EmployeeFormModal
          isOpen={isFormOpen}
          onClose={() => setIsFormOpen(false)}
          onSave={handleSaveEmployee}
          employeeToEdit={employeeToEdit}
          departments={departments}
        />
      )}

      {/* Assign Schedule Modal */}
      {isScheduleOpen && (
        <AssignScheduleModal
          isOpen={isScheduleOpen}
          onClose={() => setIsScheduleOpen(false)}
          employee={employeeForSchedule}
          onSaved={fetchEmployees}
        />
      )}

      {/* Send Notification Modal */}
      {isNotifOpen && (
        <SendNotificationModal
          isOpen={isNotifOpen}
          onClose={() => setIsNotifOpen(false)}
          allEmployees={
            allActiveEmployees.length > 0
              ? allActiveEmployees
              : employees.filter((e) => e.status === 'active')
          }
          selectedEmployee={employeeForNotif}
          onSent={fetchEmployees}
        />
      )}
    </div>
  );
}
