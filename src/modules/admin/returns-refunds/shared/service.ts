import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api/client';
import type { Filters, Result } from '../../customers/shared/contracts';
import {
  endpoints,
  lists,
  type Activity,
  type Command,
  type Config,
  type Eligibility,
  type EligibilityInput,
  type OrderChoice,
  type Policy,
  type RefundDetail,
  type RefundMode,
  type RefundQuote,
  type ReturnDetail,
  type ReversePartner,
  type Section,
} from './domain';

const base = '/admin/';
const key = ['admin', 'returns-refunds'];
const get = <T>(path: string) => apiRequest<T>(base + path);
const post = <T>(path: string, body: unknown) =>
  apiRequest<T>(base + path, { method: 'POST', body: JSON.stringify(body) });
const e = encodeURIComponent;

export const loadReturns = (section: Section, filters: Filters) =>
  get<Result>(lists[section] + '?' + new URLSearchParams(filters));
export const returnsSource = (section: Section, placeholder: string) => ({
  scope: 'returns-refunds',
  key: section,
  placeholder,
  load: (f: Filters) => loadReturns(section, f),
});
export const useReturns = (section: Section, filters: Filters) =>
  useQuery({
    queryKey: [...key, section, filters],
    queryFn: () => loadReturns(section, filters),
    placeholderData: keepPreviousData,
  });
export const useReturnsConfig = () =>
  useQuery({ queryKey: [...key, 'config'], queryFn: () => get<Config>('return-settings') });

export type PolicyRecord = {
  policy: Policy;
  target: string;
  products: { id: string; name: string; category: string }[];
  count: number;
  categories: string[];
  returns: number;
  isDefault: boolean;
  activity: Activity[];
};
type Records = {
  returns: ReturnDetail;
  'reverse-pickups': ReturnDetail;
  'return-inspections': ReturnDetail;
  replacements: ReturnDetail;
  'seller-return-adjustments': ReturnDetail;
  'return-disputes': ReturnDetail;
  'refund-requirements': RefundDetail;
  'refund-transactions': RefundDetail;
  'return-policies': PolicyRecord;
};
export const useRecord = <K extends keyof Records>(path: K, id: string) =>
  useQuery({
    queryKey: [...key, 'record', path, id],
    queryFn: () => get<Records[K]>(path + '/' + e(id)),
    enabled: !!id,
    retry: false,
  });
export const useOrderChoices = (filters: Filters) =>
  useQuery({
    queryKey: [...key, 'orders', filters],
    queryFn: () => get<OrderChoice[]>('returns/orders?' + new URLSearchParams(filters)),
    placeholderData: keepPreviousData,
  });
/** The wizard shows the checks that the engine repeats when the request is saved. */
export const useEligibility = (input: EligibilityInput | null) =>
  useQuery({
    queryKey: [...key, 'eligibility', input],
    queryFn: () => post<Eligibility>('returns/check-eligibility', input),
    enabled: !!input,
    placeholderData: keepPreviousData,
    retry: false,
  });
const loadPartners = (id: string, warehouse: string, reverse = true) =>
  get<ReversePartner[]>(
    'returns/' +
      e(id) +
      '/partners?warehouse=' +
      e(warehouse) +
      '&reverse=' +
      (reverse ? 'Yes' : 'No'),
  );
export const usePickupOptions = (order: string, warehouse: string) =>
  useQuery({
    queryKey: [...key, 'pickup-options', order, warehouse],
    queryFn: () =>
      get<ReversePartner[]>('returns/pickup-options?' + new URLSearchParams({ order, warehouse })),
    enabled: !!order && !!warehouse,
    retry: false,
  });
export const usePartners = (id: string, warehouse: string, reverse = true) =>
  useQuery({
    queryKey: [...key, 'partners', id, warehouse, reverse],
    queryFn: () => loadPartners(id, warehouse, reverse),
    enabled: !!id && !!warehouse,
    retry: false,
  });
export const useReplacementOptions = (id: string) =>
  useQuery({
    queryKey: [...key, 'replacement-options', id],
    queryFn: () =>
      get<{ itemId: string; options: { id: string; name: string }[] }[]>(
        'returns/' + e(id) + '/replacements',
      ),
    enabled: !!id,
    retry: false,
  });
export const useQuote = (
  input: { requirementId: string; amount: number; mode: RefundMode } | null,
) =>
  useQuery({
    queryKey: [...key, 'quote', input],
    queryFn: () => post<RefundQuote>('refunds/calculate', input),
    enabled: !!input,
    retry: false,
  });

export function send(c: Command) {
  let [method, path] = endpoints[c.action];
  if (c.action === 'policy' && c.data.id) {
    method = 'PATCH';
    path += '/' + e(c.data.id);
  }
  path = path.replace(':id', 'id' in c ? e(c.id) : '');
  return apiRequest<{ id: string }>(base + path, { method, body: JSON.stringify(c) });
}
export function useSend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => {
      toast.success('Return records updated');
      // Returns change orders, stock, payments, wallets and dashboard figures.
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (error) => toast.error(error.message),
  });
}
