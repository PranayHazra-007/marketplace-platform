import { apiRequest } from '@/services/api/client';
import type { AddressInput, Intent, Session, SavedAddress, PaymentContext } from './model';
const browserKey = 'checkout-browser-v1';
const root = '/customer/checkout/session';
export const pointer = 'checkout-active-v1';
export type View = Session & { quote?: string };
export type Pointer = { id: string; mode: Intent['mode']; owner?: string };
export function headers(token?: string) {
  let browser = sessionStorage.getItem(browserKey);
  if (!browser) {
    browser = crypto.randomUUID();
    sessionStorage.setItem(browserKey, browser);
  }
  return {
    'X-Checkout-Browser': browser,
    'X-Device': matchMedia('(max-width:760px)').matches ? 'mobile' : 'desktop',
    ...(token ? { 'X-Demo-Session': token } : {}),
  };
}
export function getPointer(): Pointer | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(pointer) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
}
export function keepPointer(value: Pointer) {
  sessionStorage.setItem(pointer, JSON.stringify(value));
}
export function startSession(intent: Intent, token?: string) {
  return apiRequest<View>(root, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify(intent),
  });
}
export function sessionRequest<T = View>(
  id: string,
  token?: string,
  path = '',
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
) {
  return apiRequest<T>(root + '/' + encodeURIComponent(id) + path, {
    method,
    headers: headers(token),
    body: JSON.stringify(body),
    signal,
  });
}
export const preparePayment = (id: string, token?: string) =>
  sessionRequest<PaymentContext>(id, token, '/prepare-payment', 'POST');
export function addressBook(token: string, method = 'GET', id?: string, body?: AddressInput) {
  return apiRequest<SavedAddress[]>(
    '/customer/addresses' + (id ? '/' + encodeURIComponent(id) : ''),
    { method, headers: headers(token), body: JSON.stringify(body) },
  );
}
