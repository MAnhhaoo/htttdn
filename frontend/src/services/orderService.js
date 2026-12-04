import { apiClient } from './apiClient';

export const orderService = {
  checkout: async (data) => {
    return await apiClient.post('/orders/checkout', data);
  },
  
  getOrders: async (params = {}) => {
    return await apiClient.get('/orders/mine', { params });
  },

  getOrderById: async (id) => {
    return await apiClient.get(`/orders/${id}`);
  },

  cancelOrder: async (id, note) => {
    return await apiClient.patch(`/orders/${id}/status`, { status: 'cancelled', note });
  },

  requestRefund: async (id, reason) => {
    return await apiClient.post(`/orders/${id}/refund-request`, { reason });
  },

  reorder: async (orderIds) => {
    return await apiClient.post('/orders/reorder', { orderIds });
  },

  getMySpending: async () => {
    return await apiClient.get('/client/reports/my-spending');
  },
};
