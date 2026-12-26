import { apiRequest } from '@/services/api/client';
import type {
  AuthRequests,
  CustomerAuthResponse,
  CustomerSession,
  Policy,
  VerificationChallenge,
} from './contracts';
const base = '/customer/auth/';
export const send = <K extends keyof AuthRequests>(path: K, data: AuthRequests[K]) =>
  apiRequest<CustomerAuthResponse>(base + path, { method: 'POST', body: JSON.stringify(data) });
export const getPolicy = () => apiRequest<Policy>(base + 'policy');
export const getProfile = (token: string) =>
  apiRequest<CustomerSession>(base + 'me', { headers: { 'X-Demo-Session': token } });
export const getDemoCode = (id: string) => apiRequest<{ code: string }>(base + 'demo-code/' + id);
export const ticketKey = 'storefront-ticket-v1',
  flowKey = 'storefront-flow-v1';
export const token = () => sessionStorage.getItem(ticketKey) || localStorage.getItem(ticketKey);
export function storeTicket(session: CustomerSession | null) {
  sessionStorage.removeItem(ticketKey);
  localStorage.removeItem(ticketKey);
  if (session) (session.remember ? localStorage : sessionStorage).setItem(ticketKey, session.token);
}
export function pending(): VerificationChallenge | null {
  try {
    return JSON.parse(sessionStorage.getItem(flowKey) ?? 'null');
  } catch {
    return null;
  }
}
