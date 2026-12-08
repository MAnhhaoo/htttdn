export function normalizeDepartment(department) {
  return String(department || '')
    .trim()
    .toLowerCase();
}

export function isShippingDepartment(department) {
  const dept = normalizeDepartment(department);
  return (
    dept.includes('vận chuyển') ||
    dept.includes('giao nhận') ||
    dept.includes('shipping') ||
    dept.includes('bưu tá') ||
    dept.includes('delivery')
  );
}

export function isCoordinatorDepartment(department) {
  const dept = normalizeDepartment(department);
  return (
    dept.includes('điều phối') ||
    dept.includes('vendor') ||
    dept.includes('coordinator')
  );
}

export function isExceptionDepartment(department) {
  const dept = normalizeDepartment(department);
  return (
    dept.includes('sự cố') ||
    dept.includes('ngoại lệ') ||
    dept.includes('exception')
  );
}
