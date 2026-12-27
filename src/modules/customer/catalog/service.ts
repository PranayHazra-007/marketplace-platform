import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiRequest, ApiError } from '@/services/api/client';
import { useCustomer } from '../stores/customer';
import { serialize, type RequestState, type Listing, type Directory, type Scope } from './model';
export function useDirectory() {
  return useQuery({
    queryKey: ['storefront', 'directory'],
    queryFn: ({ signal }) => apiRequest<Directory>('/storefront/catalog/directory', { signal }),
    staleTime: 0,
  });
}
export function useListing(scope: Scope, q: RequestState, enabled = true) {
  const session = useCustomer((s) => s.session);
  const params = serialize(q);
  params.delete('view');
  if (scope.query) params.set('q', scope.query);
  if (scope.category) params.set('scopeCategory', scope.category);
  if (scope.brand) params.set('scopeBrand', scope.brand);
  const [mobile, set] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width:760px)').matches,
  );
  useEffect(() => {
    const m = window.matchMedia('(max-width:760px)'),
      sync = () => set(m.matches);
    m.addEventListener('change', sync);
    return () => m.removeEventListener('change', sync);
  }, []);
  if (mobile) params.set('device', 'mobile');
  const key = params.toString();
  return useQuery<Listing>({
    queryKey: ['storefront', 'listing', scope, session?.id, key],
    enabled,
    staleTime: 0,
    placeholderData: (last, previous) =>
      JSON.stringify(previous?.queryKey[2]) === JSON.stringify(scope) &&
      previous?.queryKey[3] === session?.id
        ? last
        : undefined,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 1,
    queryFn: ({ signal }) =>
      apiRequest<Listing>('/storefront/catalog/listing?' + key, {
        signal,
        headers: session ? { 'X-Demo-Session': session.token } : {},
      }),
  });
}
export function useDebounced<T>(value: T, wait = 220) {
  const [stable, set] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => set(value), wait);
    return () => clearTimeout(id);
  }, [value, wait]);
  return stable;
}
export function useMetadata(
  title: string,
  description: string,
  filtered = false,
  collection?: string,
  query?: string,
) {
  useEffect(() => {
    const tags: HTMLElement[] = [];
    document.title = title;
    function meta(name: string, content: string) {
      const tag = document.createElement('meta');
      tag.name = name;
      tag.content = content;
      document.head.append(tag);
      tags.push(tag);
    }
    meta('description', description);
    if (filtered) meta('robots', 'noindex,follow');
    const link = document.createElement('link');
    link.rel = 'canonical';
    link.href =
      window.location.origin +
      window.location.pathname +
      (query
        ? '?' + new URLSearchParams({ q: query })
        : collection
          ? '?collection=' + collection
          : '');
    document.head.append(link);
    return () => {
      tags.forEach((t) => t.remove());
      link.remove();
    };
  }, [title, description, filtered, collection, query]);
}
