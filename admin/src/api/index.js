import axiosClient from './axiosClient';

// ==================== AUTH ====================

export const authApi = {
  signIn: (data) => axiosClient.post('/auth/sign-in', data),
  signOut: () => axiosClient.post('/auth/sign-out'),
  refreshToken: () => axiosClient.post('/auth/refresh-token'),
  getProfile: () => axiosClient.get('/admins/profile'),
};

// ==================== USERS ====================

export const usersApi = {
  getUsers: (params = {}) => axiosClient.get('/users', { params }),
  getUser: (id) => axiosClient.get(`/users/${id}`),
  createUser: (data) => axiosClient.post('/users', data),
  updateUser: (id, data) => axiosClient.patch(`/users/${id}`, data),
  updateUserStatus: (id, status) => axiosClient.patch(`/users/${id}/status`, { status }),
  deleteUser: (id) => axiosClient.delete(`/users/${id}`),
  uploadAvatar: async (file) => {
    const formData = new FormData();
    formData.append('avatar', file);
    const res = await axiosClient.post('/users/upload-avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res?.data?.data?.url || res?.data?.url || res?.url;
  },
};

// ==================== VENDORS ====================

export const vendorsApi = {
  getVendors: (params = {}) => axiosClient.get('/vendors', { params }),
  getVendor: (id) => axiosClient.get(`/vendors/${id}`),
  updateVendor: (id, data) => axiosClient.patch(`/vendors/${id}`, data),
  getRegistrations: (params = {}) => axiosClient.get('/vendors/admin/registrations', { params }),
  approveRegistration: (id, data = {}) => axiosClient.patch(`/vendors/admin/registrations/${id}/approve`, data),
  rejectRegistration: (id, data = {}) => axiosClient.patch(`/vendors/admin/registrations/${id}/reject`, data),
};

// ==================== CATEGORIES ====================

export const categoriesApi = {
  getCategories: (params = {}) => axiosClient.get('/categories', { params: { includeAll: true, ...params } }),
  toggleLock: (id) => axiosClient.patch(`/categories/${id}/toggle-lock`),
  createCategory: (data) => axiosClient.post('/categories', data),
  updateCategory: (id, data) => axiosClient.patch(`/categories/${id}`, data),
  deleteCategory: (id) => axiosClient.delete(`/categories/${id}`),
};

// ==================== ORDERS ====================

export const ordersApi = {
  getOrders: (params = {}) => axiosClient.get('/orders/admin/all', { params }),
  getOrder: (id) => axiosClient.get(`/orders/${id}`),
  updateOrderStatus: (id, status, note) => axiosClient.patch(`/orders/${id}/status`, { status, note }),
  assignOrder: (id, data) => axiosClient.patch(`/orders/${id}/assign`, data),
  autoAssignOrder: (id, params = {}) => axiosClient.post(`/orders/${id}/auto-assign`, null, { params }),
  autoAssignAll: () => axiosClient.post('/orders/admin/auto-assign-all'),
};

// ==================== VOUCHERS ====================

export const vouchersApi = {
  getVouchers: (params = {}) => axiosClient.get('/vouchers/admin/all', { params }),
  getVoucherUsage: (id) => axiosClient.get(`/vouchers/${id}/usage`),
  createVoucher: (data) => axiosClient.post('/vouchers', data),
  updateVoucher: (id, data) => axiosClient.patch(`/vouchers/${id}`, data),
  setStatus: (id, status) => axiosClient.patch(`/vouchers/${id}/status`, { status }),
  extendVoucher: (id, endDate) => axiosClient.patch(`/vouchers/${id}/extend`, { endDate }),
  deleteVoucher: (id) => axiosClient.delete(`/vouchers/${id}`),
};

// ==================== PRODUCTS & PROMOTIONS ====================

export const productsApi = {
  getProducts: (params = {}) => axiosClient.get('/products', { params }),
  adjustStock: (variantId, data) => axiosClient.post(`/products/variants/${variantId}/stock`, data),
  getStockHistory: (productId) => axiosClient.get(`/products/${productId}/stock-history`),
};

export const promotionsApi = {
  list: (params = {}) => axiosClient.get('/promotions', { params }),
  getById: (id) => axiosClient.get(`/promotions/${id}`),
  create: (data) => axiosClient.post('/promotions', data),
  update: (id, data) => axiosClient.patch(`/promotions/${id}`, data),
  toggleActive: (id, isActive) => axiosClient.patch(`/promotions/${id}/toggle-active`, { isActive }),
  remove: (id) => axiosClient.delete(`/promotions/${id}`),
};

// ==================== EXCEL EXPORT / IMPORT ====================

export async function downloadBlobResponse(response, fallbackFilename) {
  const blob = response?.data instanceof Blob ? response.data : new Blob([response?.data ?? response]);
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fallbackFilename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export const excelApi = {
  exportAnalytics: (params = {}) =>
    axiosClient.get('/excel/export/analytics', { params, responseType: 'blob' }),
  exportTopProductsPeriod: (params = {}) =>
    axiosClient.get('/excel/export/top-products-period', { params, responseType: 'blob' }),
  exportOrders: (params = {}) =>
    axiosClient.get('/excel/export/orders', { params, responseType: 'blob' }),
  exportProducts: () =>
    axiosClient.get('/excel/export/products', { responseType: 'blob' }),
  exportPromotions: (params = {}) =>
    axiosClient.get('/excel/export/promotions', { params, responseType: 'blob' }),
  downloadStockTemplate: () =>
    axiosClient.get('/excel/template/stock-import', { responseType: 'blob' }),
  importStock: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return axiosClient.post('/excel/import/stock', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

// ==================== REVIEWS ====================

export const reviewsApi = {
  getReviews: (params = {}) => axiosClient.get('/reviews/admin/all', { params }),
  deleteReview: (id) => axiosClient.delete(`/reviews/admin/${id}`),
};

// ==================== REPORTS & ANALYTICS ====================

export const reportsApi = {
  getAnalytics: (params = {}) => axiosClient.get('/admin/reports/analytics', { params }),
  getTopProductsPeriod: (params = {}) =>
    axiosClient.get('/admin/reports/top-products-period', { params }),
  getCustomerReport: (params = {}) => axiosClient.get('/admin/reports/customers', { params }),
  getCustomerAnalytics: (params = {}) => axiosClient.get('/admin/reports/customer-analytics', { params }),
  getFinanceConfig: () => axiosClient.get('/admin/reports/finance-config'),
  updateFinanceConfig: (data) => axiosClient.post('/admin/reports/finance-config', data),
};

// ==================== EMPLOYEES ====================

export const employeesApi = {
  getEmployees: (params = {}) => axiosClient.get('/employees', { params }),
  getDepartments: () => axiosClient.get('/employees/departments'),
  getEmployee: (id) => axiosClient.get(`/employees/${id}`),
  createEmployee: (data) => axiosClient.post('/employees', data),
  updateEmployee: (id, data) => axiosClient.patch(`/employees/${id}`, data),
  updateStatus: (id, status) => axiosClient.patch(`/employees/${id}/status`, { status }),
  updateSchedule: (id, data) => axiosClient.patch(`/employees/${id}/schedule`, data),
  sendNotification: (data) => axiosClient.post('/employees/notifications/send', data),
};

// ==================== SHIPPING ====================

export const shippingApi = {
  getShipments: (params = {}) => axiosClient.get('/shipping/shipments', { params }),
  getShipment: (id) => axiosClient.get(`/shipping/shipments/${id}`),
  updateStatus: (id, data) => axiosClient.patch(`/shipping/shipments/${id}/status`, data),
  assignCarrier: (id, data) => axiosClient.patch(`/shipping/shipments/${id}/assign`, data),
  randomAssignCarrier: (id) => axiosClient.post(`/shipping/shipments/${id}/random-assign`),
  randomAssignAll: () => axiosClient.post('/shipping/shipments/random-assign-all'),
};

// ==================== SURVEYS ====================

export const surveysApi = {
  getSurveys: (params = {}) => axiosClient.get('/surveys/admin/all', { params }),
  getMine: (params = {}) => axiosClient.get('/surveys/mine', { params }),
  getTemplates: (target = 'client') => axiosClient.get('/surveys/templates', { params: { target } }),
  createSurvey: (data) => axiosClient.post('/surveys', data),
  getSurveyDetail: (id) => axiosClient.get(`/surveys/${id}/manage`),
  updateSurvey: (id, data) => axiosClient.patch(`/surveys/${id}`, data),
  changeStatus: (id, status) => axiosClient.patch(`/surveys/${id}/status`, { status }),
  extendSurvey: (id, endDate) => axiosClient.patch(`/surveys/${id}/extend`, { endDate }),
  getResults: (id, params = {}) => axiosClient.get(`/surveys/${id}/results`, { params }),
  deleteSurvey: (id) => axiosClient.delete(`/surveys/${id}`),
};

// ==================== NOTIFICATIONS ====================

export const notificationsApi = {
  getNotifications: (params = {}) => axiosClient.get('/notifications', { params }),
  getUnreadCount: () => axiosClient.get('/notifications/unread-count'),
  markAsRead: (id) => axiosClient.patch(`/notifications/${id}/read`),
  markAllAsRead: () => axiosClient.patch('/notifications/read-all'),
};
