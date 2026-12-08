import { apiClient } from '../api/client';

export const dashboardService = {
  getProducts: async () => {
    return apiClient.get('/products/vendor/mine?itemPerPage=100');
  },

  getOrders: async () => {
    return apiClient.get('/orders/vendor/mine');
  },

  getTopProductsPeriod: async (params = {}) => {
    return apiClient.get('/vendor/reports/top-products-period', { params });
  },

  getCustomersReport: async (params = { limit: 10 }) => {
    return apiClient.get('/vendor/reports/customers', { params });
  },

  exportTopProductsPeriodExcel: async (params = {}) => {
    return apiClient.get('/excel/export/top-products-period', {
      params,
      responseType: 'blob',
    });
  },
};
