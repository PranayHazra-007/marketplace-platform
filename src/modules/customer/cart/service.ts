import { apiRequest } from '@/services/api/client';
import type { Cart, CheckoutContext, Command, Ref } from './model';
const root = '/customer/cart';
function headers(token?: string) {
  return {
    'X-Device':
      typeof window !== 'undefined' && window.matchMedia('(max-width:760px)').matches
        ? 'mobile'
        : 'desktop',
    ...(token ? { 'X-Demo-Session': token } : {}),
  };
}
export const loadCart = (token?: string, signal?: AbortSignal) =>
  apiRequest<Cart>(root, { headers: headers(token), signal });
export const prepare = (token?: string, input?: Ref & { quantity: number }) =>
  apiRequest<CheckoutContext>(root + (input ? '/prepare-buy-now' : '/prepare-checkout'), {
    method: 'POST',
    headers: headers(token),
    body: input ? JSON.stringify(input) : undefined,
  });
export function updateCart(c: Command, token?: string) {
  const send = (path: string, method = 'POST', body?: unknown) =>
    apiRequest<Cart>(root + path, { method, headers: headers(token), body: JSON.stringify(body) });
  switch (c.type) {
    case 'add':
      return send('/items', 'POST', {
        productId: c.productId,
        variantId: c.variantId,
        quantity: c.quantity,
      });
    case 'edit':
      return send('/items/' + c.id, 'PATCH', { variantId: c.variantId, quantity: c.quantity });
    case 'select':
      return send('/selection', 'POST', { ids: c.ids, selected: c.selected });
    case 'remove':
      return c.ids.length === 1
        ? send('/items/' + c.ids[0], 'DELETE')
        : send('/items/bulk-remove', 'POST', { ids: c.ids });
    case 'clear':
      return send('/items', 'DELETE');
    case 'save':
      return send('/saved-for-later', 'POST', { id: c.id });
    case 'restore':
      return send('/saved-for-later/' + c.id + '/restore');
    case 'discard':
      return send('/saved-for-later/' + c.id, 'DELETE');
    case 'coupon':
      return send('/coupons/apply', 'POST', { code: c.code });
    case 'estimate':
      return send('/estimate', 'POST', { pin: c.pin });
    default:
      return send('/' + c.type);
  }
}
