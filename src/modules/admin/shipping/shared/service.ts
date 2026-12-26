import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api/client';
import type { Filters, Result } from '../../customers/shared/contracts';
import {
  endpoints,
  lists,
  saved,
  type Activity,
  type Assignment,
  type Availability,
  type CheckInput,
  type Command,
  type Config,
  type Fulfillment,
  type ImportRow,
  type Partner,
  type Performance,
  type Pickup,
  type Rate,
  type Rto,
  type Rule,
  type Section,
  type Shipment,
  type ShipmentDetail,
  type Zone,
} from './domain';

const base = '/admin/';
const key = ['admin', 'shipping'];
const get = <T>(path: string) => apiRequest<T>(base + path);
export const loadShipping = (section: Section, filters: Filters) =>
  get<Result>(lists[section] + '?' + new URLSearchParams(filters));
export const shippingSource = (section: Section, placeholder: string) => ({
  scope: 'shipping',
  key: section,
  placeholder,
  load: (f: Filters) => loadShipping(section, f),
});
export const useShipping = (section: Section, filters: Filters) =>
  useQuery({
    queryKey: [...key, section, filters],
    queryFn: () => loadShipping(section, filters),
    placeholderData: keepPreviousData,
  });
export const useShippingConfig = () =>
  useQuery({ queryKey: [...key, 'config'], queryFn: () => get<Config>('shipping-settings') });

type Records = {
  shipments: ShipmentDetail & { due: number };
  'shipping-partners': { partner: Partner; from: string; to: string; performance: Performance };
  'shipping-zones': Zone;
  'shipping-serviceability': Rule;
  'shipping-rates': Rate;
  'shipping-pickups': { pickup: Pickup; shipments: Shipment[]; activity: Activity[] };
  'delivery-assignments': { assignment: Assignment; activity: Activity[] };
  'rto-shipments': { rto: Rto; shipment: Shipment; activity: Activity[] };
};
export const useRecord = <K extends keyof Records>(path: K, id: string) =>
  useQuery({
    queryKey: [...key, 'record', path, id],
    queryFn: () => get<Records[K]>(path + '/' + encodeURIComponent(id)),
    enabled: !!id,
    retry: false,
  });
export const useFulfillments = (filters: Filters) =>
  useQuery({
    queryKey: [...key, 'fulfillments', filters],
    queryFn: () => get<Fulfillment[]>('shipping/fulfillments?' + new URLSearchParams(filters)),
    placeholderData: keepPreviousData,
  });
/** The serviceability checker, the rate calculator and the create wizard use the same rules. */
export const useAvailability = (input: CheckInput | null) =>
  useQuery({
    queryKey: [...key, 'check', input],
    queryFn: () =>
      apiRequest<Availability>(base + 'shipping-serviceability/check', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    enabled: !!input,
    retry: false,
  });

export function send(c: Command) {
  let [method, path] = endpoints[c.action];
  if (saved.some((a) => a === c.action) && 'data' in c && c.data.id) {
    method = 'PATCH';
    path += '/' + encodeURIComponent(c.data.id);
  }
  path = path.replace(/:(\w+)/, (_, name: string) =>
    encodeURIComponent(String((c as Record<string, unknown>)[name])),
  );
  return apiRequest<{ id: string; rows?: ImportRow[]; imported?: number }>(base + path, {
    method,
    body: JSON.stringify(c),
  });
}
export function useSend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (_, c) => {
      if (c.action === 'import' && !c.commit) return;
      toast.success('Shipping records updated');
      // Shipping changes orders, stock, payments and dashboard figures.
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (e) => toast.error(e.message),
  });
}
