import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { brandService } from '../services/brands';
import type { BrandInput, BrandListRequest } from '../types';

export const brandsKey = ['admin', 'brands'] as const;

export const queryBrands = {
  list: (request: BrandListRequest) =>
    queryOptions({
      queryKey: [...brandsKey, 'list', request],
      queryFn: ({ signal }) => brandService.list(request, signal),
      refetchOnMount: 'always',
    }),
  summary: () =>
    queryOptions({
      queryKey: [...brandsKey, 'summary'],
      queryFn: ({ signal }) => brandService.summary(signal),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: [...brandsKey, 'detail', id],
      queryFn: ({ signal }) => brandService.detail(id, signal),
      refetchOnMount: 'always',
    }),
};

export function useSaveBrand() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ values, id }: { values: BrandInput; id?: string }) =>
      brandService.save(values, id),
    onSuccess: () => client.invalidateQueries({ queryKey: brandsKey }),
  });
}

export function useBrandAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: brandService.action,
    onSuccess: async ({ count }, { action, ids }) => {
      if (action === 'delete') {
        ids.forEach((id) =>
          client.removeQueries({ queryKey: queryBrands.detail(id).queryKey, type: 'inactive' }),
        );
      }
      await client.invalidateQueries({
        queryKey: brandsKey,
        predicate: (query) =>
          action !== 'delete' ||
          query.queryKey[2] !== 'detail' ||
          !ids.includes(String(query.queryKey[3])),
      });
      const messages = {
        activate: 'activated',
        deactivate: 'deactivated',
        feature: 'marked as featured',
        unfeature: 'removed from featured',
        delete: 'deleted',
      };
      toast.success((count === 1 ? 'Brand ' : count + ' brands ') + messages[action]);
    },
    onError: (error) => toast.error(error.message),
  });
}
