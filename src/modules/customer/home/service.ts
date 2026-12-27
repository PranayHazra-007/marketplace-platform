import { useEffect, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, apiRequest } from '@/services/api/client';
import type { HomeResponse, Subscription } from './model';
import { useCustomer } from '../stores/customer';
import { recent, recentKey } from './history';
const headers = (token?: string): HeadersInit => (token ? { 'X-Demo-Session': token } : {});
export function subscribe(data: Subscription, token?: string) {
  return apiRequest<{ subscribed: boolean }>('/storefront/newsletter/subscribe', {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify(data),
  });
}
const media = () => window.matchMedia('(max-width:760px)');
function listen(fn: () => void) {
  const m = media();
  m.addEventListener('change', fn);
  return () => m.removeEventListener('change', fn);
}
export function useHome() {
  return usePersonalized<HomeResponse>('home');
}
export function usePersonalized<T extends { refreshAt?: number }>(path: string) {
  const { session, initialized } = useCustomer();
  const mobile = useSyncExternalStore(
    listen,
    () => media().matches,
    () => false,
  );
  const device = mobile ? 'mobile' : 'desktop';
  const query = useQuery({
    queryKey: ['storefront', path, session?.id ?? 'guest', device],
    enabled: initialized,
    staleTime: 0,
    gcTime: 0,
    retry: (attempt, error) => !(error instanceof ApiError && error.status === 404) && attempt < 2,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ device });
      for (const slug of recent(session?.id)) params.append('view', slug);
      return apiRequest<T>('/storefront/' + path + '?' + params, {
        headers: headers(session?.token),
        signal,
      });
    },
  });
  const { refetch, data } = query;
  useEffect(() => {
    if (!data?.refreshAt) return;
    const timer = setTimeout(
      () => void refetch(),
      Math.min(2147483647, Math.max(100, data.refreshAt - Date.now() + 50)),
    );
    return () => clearTimeout(timer);
  }, [refetch, data?.refreshAt, query.dataUpdatedAt]);
  return {
    ...query,
    clear: () => {
      localStorage.removeItem(recentKey(session?.id));
      void refetch();
    },
  };
}
