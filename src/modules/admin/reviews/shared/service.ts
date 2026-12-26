import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api/client';
import type { Filters, Result } from '../../customers/shared/contracts';
import {
  endpoints,
  lists,
  type Choice,
  type Command,
  type Eligibility,
  type EligibilityInput,
  type ProductReviewSummary,
  type ReviewDetail,
  type SellerRatingSummary,
  type Section,
  type Settings,
} from './domain';

const base = '/admin/';
const key = ['admin', 'reviews'];
const get = <T>(path: string) => apiRequest<T>(base + path);
const post = <T>(path: string, body: unknown) =>
  apiRequest<T>(base + path, { method: 'POST', body: JSON.stringify(body) });
const e = encodeURIComponent;

export const loadReviews = (section: Section, filters: Filters) =>
  get<Result>(lists[section] + '?' + new URLSearchParams(filters));
export const reviewsSource = (section: Section, placeholder: string) => ({
  scope: 'reviews',
  key: section,
  placeholder,
  load: (f: Filters) => loadReviews(section, f),
});
export const useReviews = (section: Section, filters: Filters) =>
  useQuery({
    queryKey: [...key, section, filters],
    queryFn: () => loadReviews(section, filters),
    placeholderData: keepPreviousData,
  });
export type Config = {
  settings: Settings;
  options: Record<string, readonly string[]>;
  sellers: { id: string; name: string }[];
  customers: { id: string; name: string }[];
};
export const useReviewsConfig = () =>
  useQuery({ queryKey: [...key, 'config'], queryFn: () => get<Config>('review-settings') });
type Records = {
  reviews: ReviewDetail;
  'review-reports': ReviewDetail;
  'review-media': ReviewDetail;
  'review-replies': ReviewDetail;
};
export const useRecord = <K extends keyof Records>(path: K, id: string) =>
  useQuery({
    queryKey: [...key, 'record', path, id],
    queryFn: () => get<Records[K]>(path + '/' + e(id)),
    enabled: !!id,
    retry: false,
  });
export const useChoices = (search: string, customerId = '') =>
  useQuery({
    queryKey: [...key, 'choices', search, customerId],
    queryFn: () => get<Choice[]>('reviews/choices?' + new URLSearchParams({ search, customerId })),
    placeholderData: keepPreviousData,
  });
/** The wizard shows the checks that the engine repeats when the review is saved. */
export const useEligibility = (input: EligibilityInput | null) =>
  useQuery({
    queryKey: [...key, 'eligibility', input],
    queryFn: () => post<Eligibility>('reviews/check-eligibility', input),
    enabled: !!input,
    placeholderData: keepPreviousData,
    retry: false,
  });
export const useProductSummary = (productId: string) =>
  useQuery({
    queryKey: [...key, 'product-summary', productId],
    queryFn: () => get<ProductReviewSummary>('products/' + e(productId) + '/review-summary'),
    enabled: !!productId,
  });
export const useSellerSummary = (sellerId: string) =>
  useQuery({
    queryKey: [...key, 'seller-summary', sellerId],
    queryFn: () => get<SellerRatingSummary>('sellers/' + e(sellerId) + '/rating-summary'),
    enabled: !!sellerId,
  });

export function send(c: Command) {
  const [method, path] = endpoints[c.action];
  const url = path
    .replace(':id', 'id' in c ? e(c.id) : '')
    .replace(':reviewId', 'reviewId' in c ? e(c.reviewId) : '');
  return apiRequest<{ id: string }>(base + url, { method, body: JSON.stringify(c) });
}
export function useSend(quiet = false) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => {
      if (!quiet) toast.success('Review records updated');
      // Ratings show on products, sellers, customers, orders and the dashboard.
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (error) => toast.error(error.message),
  });
}
