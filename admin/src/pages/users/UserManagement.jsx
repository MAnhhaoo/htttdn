import { useState, useMemo, useEffect } from 'react';
import { Search, Edit, Lock, Unlock, Loader2, Plus, RotateCcw } from 'lucide-react';
import { usersApi } from '../../api';
import { formatDate } from '../../utils/formatHelpers';
import { Button, Input, Select, PaginationFooter, useToast, useConfirm } from '../../components/ui';
import { usePaginatedCacheList } from '../../hooks/usePaginatedCacheList';
import UserFormModal from './UserFormModal';
import UserDetailModal from './UserDetailModal';
import UserSubPanel from './UserSubPanel';
import {
  ROLE_LABELS,
  formatUserAccountCode,
  getRoleBadgeClass,
  getStatusBadgeClass,
} from './userMeta';

export default function UserManagement() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const extraParams = useMemo(
    () => ({
      ...(roleFilter ? { role: roleFilter } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
    }),
    [roleFilter, statusFilter],
  );

  const {
    list: users,
    search,
    setSearch,
    loading,
    page,
    setPage,
    totalPages,
    totalItems,
    reusedFromCache,
    fetchList: fetchUsers,
    handleResetAndReuseList,
  } = usePaginatedCacheList({
    fetcher: usersApi.getUsers,
    itemsPerPage: 10,
    extraParams,
    isDefaultExtraParams: !roleFilter && !statusFilter,
  });

  // Main–Sub selection + live detail cache state
  const [activeUserId, setActiveUserId] = useState(null);
  const [detailReloadKey, setDetailReloadKey] = useState(0);
  const [detailState, setDetailState] = useState({ key: '', data: null });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState(null);

  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [userToView, setUserToView] = useState(null);

  const activeUser = useMemo(
    () => users.find((u) => u.id === activeUserId) || users[0] || null,
    [users, activeUserId],
  );
  const resolvedActiveId = activeUser?.id;
  const detailKey = activeUser
    ? `${activeUser.id}|${activeUser.status}|${activeUser.updatedAt || ''}|${detailReloadKey}`
    : '';
  const loadingDetail = Boolean(detailKey) && detailState.key !== detailKey;
  const activeDetailData = detailState.key === detailKey ? detailState.data : null;

  useEffect(() => {
    if (!detailKey || !resolvedActiveId) return undefined;
    let active = true;
    usersApi
      .getUser(resolvedActiveId)
      .then((res) => {
        if (!active) return;
        const data = res?.data?.data !== undefined ? res.data.data : (res?.data ?? res);
        setDetailState({ key: detailKey, data });
      })
      .catch(() => {
        if (active) setDetailState({ key: detailKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [detailKey, resolvedActiveId]);

  const handleAddClick = () => {
    setUserToEdit(null);
    setIsModalOpen(true);
  };

  const handleEditClick = (user) => {
    setUserToEdit(user);
    setIsModalOpen(true);
  };

  const handleViewClick = (user) => {
    setUserToView(user);
    setIsDetailModalOpen(true);
  };

  const handleToggleStatus = async (user) => {
    const nextStatus = user.status === 'active' ? 'inactive' : 'active';
    const actionLabel = nextStatus === 'inactive' ? 'khóa' : 'mở khóa';
    const ok = await confirm(
      `Bạn có chắc chắn muốn ${actionLabel} tài khoản ${user.fullName || user.email}?`,
    );
    if (!ok) return;
    try {
      await usersApi.updateUserStatus(user.id, nextStatus);
      toast.success(`Đã ${actionLabel} tài khoản ${user.fullName || user.email}`);
      fetchUsers(true);
      setDetailReloadKey((k) => k + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || `Không thể ${actionLabel} tài khoản`);
    }
  };

  const handleSave = async (savedData) => {
    try {
      if (userToEdit) {
        await usersApi.updateUser(userToEdit.id, savedData);
        toast.success('Đã cập nhật tài khoản thành công');
      } else {
        await usersApi.createUser(savedData);
        toast.success('Đã tạo tài khoản khách hàng thành công');
      }
      setIsModalOpen(false);
      fetchUsers(true);
      setDetailReloadKey((k) => k + 1);
    } catch (err) {
      toast.error(
        err.response?.data?.errors?.[0]?.message || err.response?.data?.message || 'Lưu thất bại',
      );
    }
  };

  const isFiltered = Boolean(search.trim() || roleFilter || statusFilter || page !== 1);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              Quản lý Khách hàng &amp; Tài khoản
            </h1>
            {reusedFromCache && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800">
                ⚡ Tái sử dụng DS gốc (Cache)
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {totalItems} tài khoản người dùng • Chọn một tài khoản bên trái để xem hồ sơ, đơn hàng và địa chỉ
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {isFiltered && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                handleResetAndReuseList(() => {
                  setRoleFilter('');
                  setStatusFilter('');
                })
              }
              className="flex items-center gap-1.5 border-indigo-200 text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Bỏ lọc / DS gốc
            </Button>
          )}
          <Button variant="primary" icon={Plus} onClick={handleAddClick}>
            Thêm khách hàng mới
          </Button>
        </div>
      </div>

      {/* Main-Sub Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[13fr_8fr] gap-5 items-start">
        {/* MAIN: Danh sách khách hàng & tài khoản */}
        <div className="bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-3">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Tìm kiếm khách hàng, email, mã người dùng..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 focus:ring-[#2A5C4A] focus:border-[#2A5C4A]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  options={[
                    { value: '', label: 'Tất cả vai trò' },
                    { value: 'customer', label: 'Khách hàng' },
                    { value: 'vendor', label: 'Đối tác bán hàng' },
                    { value: 'employee', label: 'Nhân viên' },
                    { value: 'admin', label: 'Quản trị viên' },
                  ]}
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="w-44"
                />
                <Select
                  options={[
                    { value: '', label: 'Tất cả trạng thái' },
                    { value: 'active', label: 'Đang hoạt động' },
                    { value: 'inactive', label: 'Đã khóa' },
                  ]}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-44"
                />
              </div>
              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                Hiển thị {users.length} / {totalItems} tài khoản
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-6 h-6 animate-spin text-[#1A3A2C] dark:text-[#DEC47E]" />
                <span className="ml-2 text-xs text-slate-500">Đang tải danh sách tài khoản...</span>
              </div>
            ) : users.length === 0 ? (
              <div className="text-center py-16 text-sm text-slate-500 dark:text-slate-400">
                Không tìm thấy người dùng nào.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="px-3.5 py-2.5">Tài khoản</th>
                    <th className="px-3 py-2.5">Vai trò / Trạng thái</th>
                    <th className="px-3 py-2.5">Ngày tham gia</th>
                    <th className="px-3.5 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {users.map((user) => {
                    const code = formatUserAccountCode(user);
                    const isLocked = user.status === 'inactive';
                    const isSelected = activeUser?.id === user.id;

                    return (
                      <tr
                        key={user.id}
                        onClick={() => setActiveUserId(user.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#1A3A2C]/6 dark:bg-[#2A5C4A]/20'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-3.5 py-3 align-top">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 mt-2 ${
                                isSelected ? 'bg-[#1A3A2C] dark:bg-[#DEC47E]' : 'bg-transparent'
                              }`}
                            />
                            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300 overflow-hidden shrink-0">
                              {user.avatarUrl ? (
                                <img
                                  src={user.avatarUrl}
                                  alt={user.fullName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                user.fullName?.charAt(0)?.toUpperCase() || '?'
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[230px]">
                                {user.fullName}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded border border-slate-200/80 dark:border-slate-700">
                                  {code}
                                </span>
                                <span className="text-[11px] text-slate-400 truncate max-w-[180px]">
                                  {user.email}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${getRoleBadgeClass(user.role)}`}
                            >
                              {ROLE_LABELS[user.role] || user.role}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${getStatusBadgeClass(user.status)}`}
                            >
                              {isLocked ? 'Đã khóa' : 'Hoạt động'}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-3 align-top text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatDate(user.createdAt)}
                        </td>

                        <td
                          className="px-3.5 py-3 align-top text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={Edit}
                              className="text-slate-400 hover:text-[#1A3A2C] dark:hover:text-[#DEC47E]"
                              onClick={() => handleEditClick(user)}
                              title="Chỉnh sửa"
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={isLocked ? Unlock : Lock}
                              className={
                                isLocked
                                  ? 'text-slate-400 hover:text-emerald-600'
                                  : 'text-slate-400 hover:text-amber-600'
                              }
                              onClick={() => handleToggleStatus(user)}
                              title={isLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <PaginationFooter
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            onPageChange={setPage}
            itemLabel="người dùng"
          />
        </div>

        {/* SUB: Hồ sơ chi tiết tài khoản đang chọn, đơn hàng & sổ địa chỉ */}
        <UserSubPanel
          user={activeUser}
          detailData={activeDetailData}
          loadingDetail={loadingDetail}
          onViewModal={handleViewClick}
          onEdit={handleEditClick}
          onToggleStatus={handleToggleStatus}
        />
      </div>

      <UserFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        userToEdit={userToEdit}
        onSave={handleSave}
      />

      <UserDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        user={userToView}
      />
    </div>
  );
}
