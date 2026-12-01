import { createApiClient } from '@shared/api/createApiClient';

export const axiosClient = createApiClient({
  role: 'employee',
  timeout: 15000,
  unwrapData: true,
  onUnauthorized: () => {
    localStorage.removeItem('employee_token');
    localStorage.removeItem('employee_user');
    window.dispatchEvent(new CustomEvent('miva:employee-unauthorized'));
  },
});

export const authApi = {
  login: async (email, password) => {
    return axiosClient.post('/auth/sign-in', { email, password });
  },
  me: async () => {
    return axiosClient.get('/auth/me');
  },
  logout: async () => {
    return axiosClient.post('/auth/sign-out');
  },
};

export const ordersApi = {
  listAll: async (params = {}) => {
    return axiosClient.get('/orders/admin/all', { params });
  },
  getById: async (id) => {
    return axiosClient.get(`/orders/${id}`);
  },
  updateStatus: async (id, { status, note, notifyTarget, title } = {}) => {
    return axiosClient.patch(`/orders/${id}/status`, {
      status,
      ...(note !== undefined ? { note } : {}),
      ...(notifyTarget ? { notifyTarget } : {}),
      ...(title ? { title } : {}),
    });
  },
  decideRefund: async (id, { action, note }) => {
    return axiosClient.post(`/orders/${id}/refund-decision`, { action, note });
  },
};

export const profileApi = {
  getProfile: async () => {
    return axiosClient.get('/employees/profile');
  },
  updateProfile: async (data) => {
    return axiosClient.patch('/employees/profile', data);
  },
  uploadAvatar: async (file) => {
    const formData = new FormData();
    formData.append('avatar', file);
    const res = await axiosClient.post('/users/upload-avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res?.data?.url || res?.url;
  },
  getSalaryHistory: async (id) => {
    return axiosClient.get(`/employees/${id}/salary-history`);
  },
};

export const shippingApi = {
  getShipments: async (params = {}) => {
    return axiosClient.get('/shipping/shipments', { params });
  },
  getShipment: async (id) => {
    return axiosClient.get(`/shipping/shipments/${id}`);
  },
  updateStatus: async (id, data) => {
    return axiosClient.patch(`/shipping/shipments/${id}/status`, data);
  },
  assignCarrier: async (id, data) => {
    return axiosClient.patch(`/shipping/shipments/${id}/assign`, data);
  },
};

export const payrollApi = {
  getMyPayslips: async () => {
    return axiosClient.get('/payroll/my-payslips');
  },
  recordAttendance: async (data) => {
    return axiosClient.post('/payroll/attendance', data);
  },
  getAttendance: async (params = {}) => {
    return axiosClient.get('/payroll/attendance', { params });
  },
};

export const notificationsApi = {
  getMyNotifications: async (params = {}) => {
    return axiosClient.get('/employees/notifications/mine', { params });
  },
  markRead: async (notifId) => {
    return axiosClient.patch(`/employees/notifications/${notifId}/read`);
  },
  markAsRead: async (notifId) => {
    return axiosClient.patch(`/employees/notifications/${notifId}/read`);
  },
  markAllRead: async () => {
    return axiosClient.patch('/employees/notifications/read-all');
  },
  markAllAsRead: async () => {
    return axiosClient.patch('/employees/notifications/read-all');
  },
};
