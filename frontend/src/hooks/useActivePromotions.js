import { useQuery } from '@tanstack/react-query';
import { promotionService } from '../services/promotionService';

export function useActivePromotions(productIds = []) {
  const keyIds = [...new Set(productIds.filter(Boolean))].sort().join(',');
  const query = useQuery({
    queryKey: ['active-promotions', keyIds],
    queryFn: () => promotionService.getActiveCatalog(keyIds ? keyIds.split(',') : []),
    staleTime: 60_000,
    retry: false,
  });

  return {
    campaigns: query.data?.campaigns || [],
    productPromos: query.data?.productPromos || {},
    invoiceTiers: query.data?.invoiceTiers || [],
    isLoading: query.isLoading,
  };
}
