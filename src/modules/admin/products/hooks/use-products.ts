import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { productService } from '../services/products';
import type { ProductAction, ProductFilters, ProductInput } from '../types';

export const productsKey = ['admin', 'products'] as const;
export const productQueries = {
  list: (filters: ProductFilters) =>
    queryOptions({
      queryKey: [...productsKey, 'list', filters],
      queryFn: ({ signal }) => productService.list(filters, signal),
    }),
  summary: () =>
    queryOptions({
      queryKey: [...productsKey, 'summary'],
      queryFn: ({ signal }) => productService.summary(signal),
    }),
  approvals: () =>
    queryOptions({
      queryKey: [...productsKey, 'approvals'],
      queryFn: ({ signal }) => productService.approvals(signal),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: [...productsKey, 'detail', id],
      queryFn: ({ signal }) => productService.detail(id, signal),
      refetchOnMount: 'always' as const,
    }),
};
function useProductMutation<T, V>(mutationFn: (variables: V) => Promise<T>, success: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: productsKey }),
        client.invalidateQueries({ queryKey: ['admin', 'categories'] }),
        client.invalidateQueries({ queryKey: ['admin', 'brands'] }),
        client.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
      toast.success(success);
    },
    onError: (error) => toast.error(error.message),
  });
}
export const useSaveProduct = () =>
  useProductMutation(
    ({ input, id }: { input: ProductInput; id?: string }) => productService.save(input, id),
    'Product saved',
  );
export const useProductAction = () =>
  useProductMutation(
    ({ id, action, reason }: { id: string; action: ProductAction; reason?: string }) =>
      productService.action(id, action, reason),
    'Product updated',
  );
export const useProductBulk = () =>
  useProductMutation(
    ({ ids, action, reason }: { ids: string[]; action: ProductAction; reason?: string }) =>
      productService.bulk(ids, action, reason),
    'Selected products updated',
  );
export const useDuplicateProduct = () =>
  useProductMutation((id: string) => productService.duplicate(id), 'Product duplicated as a draft');
