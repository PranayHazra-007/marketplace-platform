import { apiRequest } from '@/services/api/client';
import type { Command, Shared, Wishlist } from './model';
const root = '/customer/wishlist';
function headers(token?: string) {
  return {
    'X-Device':
      typeof window !== 'undefined' && window.matchMedia('(max-width:760px)').matches
        ? 'mobile'
        : 'desktop',
    ...(token ? { 'X-Demo-Session': token } : {}),
  };
}
export const loadWishlist = (token?: string, signal?: AbortSignal) =>
  apiRequest<Wishlist>(root, { headers: headers(token), signal });
export const loadShared = (id: string, signal: AbortSignal) =>
  apiRequest<Shared>('/storefront/wishlist/shared/' + encodeURIComponent(id), {
    headers: headers(),
    signal,
  });
export function updateWishlist(c: Command, token?: string) {
  function send(url: string, method: string, body?: unknown) {
    return apiRequest<Wishlist>(root + url, {
      method,
      headers: headers(token),
      body: JSON.stringify(body),
    });
  }
  switch (c.type) {
    case 'add':
      return send('/items', 'POST', { productId: c.productId, variantId: c.variantId });
    case 'remove':
      return c.ids.length === 1
        ? send('/items/' + c.ids[0], 'DELETE')
        : send('/items/bulk-remove', 'POST', { ids: c.ids });
    case 'replace':
      return send('/items/' + c.id, 'PATCH', { variantId: c.variantId ?? null });
    case 'merge':
    case 'share':
      return send('/' + c.type, 'POST');
    case 'undo':
      return send('/items/' + c.id + '/undo', 'POST');
    case 'revoke':
      return send('/share/' + c.id, 'DELETE');
    case 'clear':
      return send('/items', 'DELETE');
    case 'alerts':
      return send('/alerts', 'PATCH', c.alerts);
  }
}
