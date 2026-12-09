export const ROLE_LABELS = {
  admin: 'Quản trị viên',
  vendor: 'Đối tác bán hàng',
  employee: 'Nhân viên',
  customer: 'Khách hàng',
};

export const GENDER_LABELS = {
  male: 'Nam',
  female: 'Nữ',
  other: 'Khác',
  prefer_not_to_say: 'Không tiết lộ',
};

export const ORDER_STATUS_META = {
  pending: { label: 'Chờ xác nhận', variant: 'warning' },
  confirmed: { label: 'Đã xác nhận', variant: 'info' },
  processing: { label: 'Đang chuẩn bị', variant: 'info' },
  shipping: { label: 'Đang giao', variant: 'brand' },
  completed: { label: 'Hoàn tất', variant: 'success' },
  cancelled: { label: 'Đã hủy', variant: 'error' },
};

export function formatUserAccountCode(user) {
  if (!user) return '';
  if (user.userCode) return user.userCode;
  const shortId = (user.id || '').slice(0, 8).toUpperCase();
  if (user.role === 'vendor') return `VND-${shortId}`;
  if (user.role === 'admin') return `ADM-${shortId}`;
  if (user.role === 'employee') return user.employeeCode || `EMP-${shortId}`;
  return `CUS-${shortId}`;
}

export function getRoleBadgeClass(role) {
  const styles = {
    admin: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
    vendor: 'bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300',
    employee: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    customer: 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  };
  return styles[role] || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

export function getStatusBadgeClass(status) {
  return status === 'active'
    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400';
}

export function formatFullAddress(addr) {
  if (!addr) return '';
  return [addr.addressLine, addr.ward, addr.district, addr.province]
    .filter(Boolean)
    .join(', ');
}
