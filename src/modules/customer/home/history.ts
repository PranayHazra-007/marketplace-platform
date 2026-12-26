import { useEffect } from 'react';
import { useCustomer } from '../stores/customer';
export const recentKey = (id?: string) => 'storefront-recent-v1-' + (id || 'guest');
export function recent(id?: string): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(recentKey(id)) || '[]');
    return Array.isArray(list)
      ? Array.from(new Set(list.filter((x): x is string => typeof x === 'string'))).slice(0, 20)
      : [];
  } catch {
    return [];
  }
}
export function trackProduct(slug: string, id?: string, limit = 20) {
  try {
    localStorage.setItem(
      recentKey(id),
      JSON.stringify([slug, ...recent(id).filter((x) => x !== slug)].slice(0, limit)),
    );
  } catch {
    /* history is optional */
  }
}
export function useViewed(slug?: string) {
  const { initialized, session } = useCustomer();
  useEffect(() => {
    if (initialized && slug) trackProduct(slug, session?.id);
  }, [initialized, session?.id, slug]);
}
