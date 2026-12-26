import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { attributeService } from '../services/attributes';
import type { AttributeFilters } from '../types';

export const attributesKey = ['admin', 'attributes'] as const;
export const defaultFilters: AttributeFilters = {
  search: '',
  group: '',
  type: '',
  category: '',
  status: 'all',
  variant: 'all',
  filterable: 'all',
  sort: 'name',
  direction: 'asc',
  page: 1,
  pageSize: 10,
};

export const attributeQueries = {
  list: (filters: AttributeFilters) =>
    queryOptions({
      queryKey: [...attributesKey, 'list', filters],
      queryFn: ({ signal }) => attributeService.list(filters, signal),
    }),
  summary: () =>
    queryOptions({
      queryKey: [...attributesKey, 'summary'],
      queryFn: ({ signal }) => attributeService.summary(signal),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: [...attributesKey, 'detail', id],
      queryFn: ({ signal }) => attributeService.detail(id, signal),
    }),
  groups: () =>
    queryOptions({
      queryKey: [...attributesKey, 'groups'],
      queryFn: ({ signal }) => attributeService.groups(signal),
    }),
  values: (id: string) =>
    queryOptions({
      queryKey: [...attributesKey, 'values', id],
      queryFn: ({ signal }) => attributeService.values(id, signal),
    }),
  configuration: (id: string) =>
    queryOptions({
      queryKey: [...attributesKey, 'configuration', id],
      queryFn: ({ signal }) => attributeService.configuration(id, signal),
      refetchOnMount: 'always',
    }),
  effective: (id: string) =>
    queryOptions({
      queryKey: [...attributesKey, 'effective', id],
      queryFn: ({ signal }) => attributeService.effective(id, signal),
      refetchOnMount: 'always',
    }),
};

export async function allAttributes(signal?: AbortSignal) {
  const filters = { ...defaultFilters, pageSize: 100 };
  const first = await attributeService.list(filters, signal);
  const items = [...first.items];
  for (let page = 2; page <= Math.ceil(first.total / 100); page++)
    items.push(...(await attributeService.list({ ...filters, page }, signal)).items);
  return items;
}

export const allAttributeQuery = () =>
  queryOptions({
    queryKey: [...attributesKey, 'all'],
    queryFn: ({ signal }) => allAttributes(signal),
  });

export function useAttributeMutation<T, V>(fn: (variables: V) => Promise<T>, message: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: attributesKey });
      toast.success(message);
    },
    onError: (error) => toast.error(error.message),
  });
}
