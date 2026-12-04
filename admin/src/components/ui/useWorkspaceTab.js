import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Hook đồng bộ tab đang chọn với query param `?tab=...` trên URL.
 */
export function useWorkspaceTab(tabs = [], defaultTab) {
  const [searchParams, setSearchParams] = useSearchParams();
  const fallbackTab = defaultTab || tabs[0]?.id || '';
  const rawTab = searchParams.get('tab');
  const activeTab = tabs.some((t) => t.id === rawTab) ? rawTab : fallbackTab;

  const setActiveTab = useCallback(
    (nextTab) => {
      const nextParams = new URLSearchParams(searchParams);
      if (!nextTab || nextTab === fallbackTab) {
        nextParams.delete('tab');
      } else {
        nextParams.set('tab', nextTab);
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams, fallbackTab],
  );

  return [activeTab, setActiveTab];
}
