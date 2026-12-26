import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api/client';
import type { Filters, Result } from '../../customers/shared/contracts';
import {
  endpoints,
  lists,
  type Batch,
  type Command,
  type Config,
  type Dispute,
  type PaymentDetail,
  type Section,
} from './domain';

const base = '/admin/';
const key = ['admin', 'payments'];
const get = <T>(path: string) => apiRequest<T>(base + path);
export const loadPayments = (section: Section, filters: Filters) =>
  get<Result>(lists[section] + '?' + new URLSearchParams(filters));
export const paymentSource = (section: Section) => ({
  scope: 'payments',
  key: section,
  placeholder: 'Reference, order or customer',
  load: (f: Filters) => loadPayments(section, f),
});
export const usePayments = (section: Section, filters: Filters) =>
  useQuery({
    queryKey: [...key, section, filters],
    queryFn: () => loadPayments(section, filters),
    placeholderData: keepPreviousData,
  });
export const usePayment = (id: string) =>
  useQuery({
    queryKey: [...key, 'record', id],
    queryFn: () => get<PaymentDetail>('payments/' + encodeURIComponent(id)),
    enabled: !!id,
    retry: false,
  });
export const usePaymentConfig = () =>
  useQuery({ queryKey: [...key, 'config'], queryFn: () => get<Config>('payment-settings') });
export const useBatch = (id: string) =>
  useQuery({
    queryKey: [...key, 'batch', id],
    queryFn: () =>
      get<
        Batch & {
          totals: Record<
            | 'records'
            | 'matched'
            | 'unmatched'
            | 'mismatched'
            | 'internal'
            | 'statement'
            | 'fees'
            | 'net'
            | 'difference',
            number
          >;
        }
      >('payment-reconciliations/' + id),
    retry: false,
  });
export const useDispute = (id: string) =>
  useQuery({
    queryKey: [...key, 'dispute', id],
    queryFn: () => get<Dispute>('payment-disputes/' + id),
    retry: false,
  });

export function send(c: Command) {
  let [method, path] = endpoints[c.action];
  if (c.action === 'method' && c.data.id) {
    method = 'PATCH';
    path += '/' + c.data.id;
  }
  path = path.replace(/:(\w+)/, (_, name: string) =>
    encodeURIComponent(String((c as Record<string, unknown>)[name])),
  );
  return apiRequest<{ id: string; warning?: string }>(base + path, {
    method,
    body: JSON.stringify(c),
  });
}
export function useSend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: ({ warning }) => {
      if (warning) toast.warning(warning);
      else toast.success('Payment records updated');
      // Payments change orders, wallets, sellers and dashboard figures.
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (e) => toast.error(e.message),
  });
}
