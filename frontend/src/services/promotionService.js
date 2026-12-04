import { apiClient } from './apiClient';

export const promotionService = {
  getActiveCatalog: async (productIds = []) => {
    const params = productIds.length ? { productIds: productIds.join(',') } : {};
    return apiClient.get('/promotions/active', { params });
  },
};
