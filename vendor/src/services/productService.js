import { apiClient } from '../api/client';

export const productService = {
  getVendorProducts: async (params = {}) => {
    return apiClient.get('/products/vendor/mine', { params });
  },
  
  getProductById: async (id) => {
    return apiClient.get(`/products/${id}`);
  },
  
  createProduct: async (data) => {
    return apiClient.post('/products', data);
  },
  
  updateProduct: async (id, data) => {
    return apiClient.patch(`/products/${id}`, data);
  },
  
  deleteProduct: async (id) => {
    return apiClient.delete(`/products/${id}`);
  },

  uploadImage: async (file) => {
    const formData = new FormData();
    formData.append('images', file);
    return apiClient.post('/products/upload-image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  adjustVariantStock: async (variantId, data) => {
    return apiClient.post(`/products/variants/${variantId}/stock`, data);
  },

  getStockHistory: async (productId) => {
    return apiClient.get(`/products/${productId}/stock-history`);
  },

  exportProductsExcel: async () => {
    return apiClient.get('/excel/export/products', { responseType: 'blob' });
  },

  downloadStockTemplate: async () => {
    return apiClient.get('/excel/template/stock-import', { responseType: 'blob' });
  },

  importStockExcel: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post('/excel/import/stock', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

export function triggerBlobDownload(blobLike, filename) {
  const blob = blobLike instanceof Blob ? blobLike : new Blob([blobLike?.data ?? blobLike]);
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

