import { apiClient } from './apiClient';

const STORAGE_KEY_PREFIX = 'miva_collected_vouchers_';

export const voucherService = {
  catalog: async (productIds) => {
    const result = await apiClient.get('/vouchers/catalog', { params: { productIds: productIds.join(',') } });
    return result.data ?? result;
  },
  previewCheckout: async (data) => {
    const result = await apiClient.post('/orders/preview', data);
    return result.data ?? result;
  },
  getAvailable: async () => {
    const result = await apiClient.get('/vouchers/available');
    return result.data ?? result;
  },
  getCollectedIds: (userId) => {
    if (!userId) return [];
    try {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
  getCollectedVouchers: (userId) => voucherService.getCollectedIds(userId),
  collectVoucher: (userId, voucherId) => {
    if (!userId || !voucherId) return [];
    const current = voucherService.getCollectedIds(userId);
    if (!current.includes(voucherId)) {
      const next = [...current, voucherId];
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(next));
      return next;
    }
    return current;
  },
  removeCollectedVoucher: (userId, voucherId) => {
    if (!userId || !voucherId) return [];
    const next = voucherService.getCollectedIds(userId).filter((id) => id !== voucherId);
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(next));
    return next;
  },
};
