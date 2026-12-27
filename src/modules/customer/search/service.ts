import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useCustomer } from '../stores/customer';
import { apiRequest } from '@/services/api/client';
import { clean, normalize, searchUrl, settings, type EventKind, type Suggestion } from './model';
import { saveHistory } from './history';
export function track(type: EventKind, term: string, count?: number, reference?: string) {
  if (
    !normalize(term) ||
    navigator.doNotTrack === '1' ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl
  )
    return;
  const safe =
    /^[\p{L}\p{M} -]{2,60}$/u.test(term) && !/(password|passcode|secret)/i.test(term)
      ? term
      : undefined;
  void apiRequest('/storefront/search/events', {
    method: 'POST',
    body: JSON.stringify({ type, term: safe, count, reference }),
  }).catch(() => {});
}
export function useSubmitSearch() {
  const id = useCustomer((s) => s.session?.id),
    navigate = useNavigate();
  return (value: string, selection?: Suggestion, correction = false) => {
    const term = clean(value);
    if (!normalize(term)) return;
    if (selection)
      track(
        'suggestion',
        term,
        undefined,
        selection.product ? 'product/' + selection.product.slug : selection.to?.slice(1),
      );
    if (selection?.product) {
      navigate('/product/' + selection.product.slug);
      return;
    }
    if (selection?.to) {
      navigate(selection.to);
      return;
    }
    if (correction) track('correction', term);
    saveHistory(id, term);
    track('submitted', term);
    navigate(searchUrl(term));
  };
}
export function useResultEvent(term: string, count?: number) {
  const seen = useRef('');
  useEffect(() => {
    if (count === undefined || !term) return;
    const key = JSON.stringify([term, count]);
    if (seen.current === key) return;
    seen.current = key;
    track(count ? 'results' : 'empty', term, count);
  }, [term, count]);
}
export function useSuggestions(value: string, enabled: boolean, mobile: boolean) {
  const session = useCustomer((s) => s.session);
  const query = enabled ? normalize(value) : '';
  const url = query
    ? 'suggestions?' + new URLSearchParams({ q: query, device: mobile ? 'mobile' : 'desktop' })
    : 'trending';
  return useQuery({
    queryKey: ['storefront', 'suggestions', session?.id, url],
    enabled: enabled && (!value || query.length >= settings.min),
    staleTime: 0,
    gcTime: typeof window === 'undefined' ? Infinity : 60000,
    retry: false,
    queryFn: ({ signal }) =>
      apiRequest<Suggestion[]>('/storefront/search/' + url, {
        signal,
        headers: session ? { 'X-Demo-Session': session.token } : {},
      }),
  });
}
