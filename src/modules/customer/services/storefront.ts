import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiRequest } from '@/services/api/client';
import type { StoreData } from '../types';
export const loadStore = <K extends keyof StoreData>(key: K, signal?: AbortSignal) =>
  apiRequest<StoreData[K]>('/storefront/' + key, { signal });
export function useStoreData<K extends keyof StoreData>(key: K) {
  return useQuery({
    queryKey: ['storefront', key],
    queryFn: ({ signal }) => loadStore(key, signal),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}
export function useSyncStore() {
  const client = useQueryClient();
  useEffect(() => {
    const refresh = (e: StorageEvent) => {
      if (e.key?.startsWith('commerce-admin-') && e.newValue !== e.oldValue)
        void client.invalidateQueries({ queryKey: ['storefront'] });
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [client]);
}
