import { createApiClient } from '@shared/api/createApiClient';

export const apiClient = createApiClient({
  role: 'client',
  timeout: 10000,
  unwrapMode: 'responseData',
});
