import { apiRequest } from '@/services/api/client';
import { headers } from '../checkout/service';
import type { Attempt, Confirmation, Method, Outcome, PaymentView } from './model';
const send = <T>(
  path: string,
  token?: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
) =>
  apiRequest<T>('/customer/' + path, {
    headers: headers(token),
    method,
    body: JSON.stringify(body),
    signal,
  });
export const startPayment = (checkoutId: string, token?: string) =>
  send<PaymentView>('payments/session', token, 'POST', { checkoutId });
export const getPayment = (id: string, token?: string, signal?: AbortSignal) =>
  send<PaymentView>('payments/session/' + id, token, 'GET', undefined, signal);
export const begin = (
  id: string,
  method: Method,
  outcome: Outcome,
  amount: number,
  requestId: string,
  token?: string,
  retrying?: string,
) =>
  send<Attempt>(
    retrying ? 'payments/attempts/' + retrying + '/retry' : 'payments/session/' + id + '/initiate',
    token,
    'POST',
    { method, outcome, amount, requestId, currency: 'INR' },
  );
export const status = (id: string, token?: string, signal?: AbortSignal) =>
  send<Attempt>('payments/attempts/' + id + '/status', token, 'GET', undefined, signal);
export const resolveAttempt = (id: string, token?: string, outcome?: 'success' | 'failed') =>
  send<Attempt>(
    'payments/attempts/' + id + (outcome ? '/resolve' : '/cancel'),
    token,
    'POST',
    outcome ? { outcome } : undefined,
  );
export const place = (id: string, token?: string) =>
  send<Attempt>('checkout/' + id + '/place-order', token, 'POST');
export const confirmation = (id: string, token?: string, signal?: AbortSignal) =>
  send<Confirmation>(
    'orders/' + encodeURIComponent(id) + '/confirmation',
    token,
    'GET',
    undefined,
    signal,
  );
export const paymentPointer = 'checkout-payment-v1';
export function paymentId() {
  return sessionStorage.getItem(paymentPointer) ?? '';
}
