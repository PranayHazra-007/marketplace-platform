import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api/client';
import type { Filters, Result } from '../../customers/shared/contracts';
import {
  checks,
  endpoints,
  lists,
  type Audience,
  type CampaignDetail,
  type CartInput,
  type Command,
  type Config,
  type Eligibility,
  type PromotionDetail,
  type RedemptionDetail,
  type Section,
  type Simulation,
} from './domain';

const base = '/admin/';
const key = ['admin', 'promotions'];
const get = <T>(path: string) => apiRequest<T>(base + path);
const post = <T>(path: string, body: unknown) =>
  apiRequest<T>(base + path, { method: 'POST', body: JSON.stringify(body) });
export const loadPromotions = (section: Section, filters: Filters) =>
  get<Result>(lists[section] + '?' + new URLSearchParams(filters));
export const promotionSource = (section: Section, placeholder: string) => ({
  scope: 'promotions',
  key: section,
  placeholder,
  load: (f: Filters) => loadPromotions(section, f),
});
export const usePromotions = (section: Section, filters: Filters) =>
  useQuery({
    queryKey: [...key, section, filters],
    queryFn: () => loadPromotions(section, filters),
    placeholderData: keepPreviousData,
  });
export const usePromotionConfig = () =>
  useQuery({ queryKey: [...key, 'config'], queryFn: () => get<Config>('promotion-settings') });

type Records = {
  promotions: PromotionDetail;
  campaigns: CampaignDetail;
  'promotion-redemptions': RedemptionDetail;
};
/** One promotion is the same record in every submodule that lists it, so one address reads it. */
export const useRecord = <K extends keyof Records>(path: K, id: string) =>
  useQuery({
    queryKey: [...key, 'record', path, id],
    queryFn: () => get<Records[K]>(path + '/' + encodeURIComponent(id)),
    enabled: !!id,
    retry: false,
  });
export const useSimulation = (cart: CartInput | null) =>
  useQuery({
    queryKey: [...key, 'simulation', cart],
    queryFn: () => post<Simulation>(checks.evaluate, cart),
    enabled: !!cart,
    retry: false,
  });
export const useAudience = (eligibility: Eligibility | null) =>
  useQuery({
    queryKey: [...key, 'audience', eligibility],
    queryFn: () => post<Audience>(checks.audience, eligibility),
    enabled: !!eligibility,
    retry: false,
  });

export function send(c: Command) {
  let [method, path] = endpoints[c.action];
  if ((c.action === 'promotion' || c.action === 'campaign') && c.data.id) {
    method = 'PATCH';
    path += '/' + encodeURIComponent(c.data.id);
  }
  path = path.replace(/:(\w+)/, (_, name: string) =>
    encodeURIComponent(String((c as Record<string, unknown>)[name])),
  );
  return apiRequest<{ id: string }>(base + path, { method, body: JSON.stringify(c) });
}
export function useSend(quiet = false) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => {
      if (!quiet) toast.success('Promotion records updated');
      // Orders, the dashboard and reports read promotion usage, so every admin query is stale.
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (e) => toast.error(e.message),
  });
}
