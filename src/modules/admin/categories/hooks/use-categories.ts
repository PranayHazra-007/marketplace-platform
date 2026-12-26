import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { categoryService } from '../services/categories';
import type { CategoryAction, CategoryInput, CategoryListRequest } from '../types';

export const categoriesKey = ['admin', 'categories'] as const;
export const queryCategories = {
  list: (request: CategoryListRequest) =>
    queryOptions({
      queryKey: [...categoriesKey, 'list', request],
      queryFn: ({ signal }) => categoryService.list(request, signal),
    }),
  summary: () =>
    queryOptions({
      queryKey: [...categoriesKey, 'summary'],
      queryFn: ({ signal }) => categoryService.summary(signal),
    }),
  tree: () =>
    queryOptions({
      queryKey: [...categoriesKey, 'tree'],
      queryFn: ({ signal }) => categoryService.tree(signal),
    }),
  details: (id: string) =>
    queryOptions({
      queryKey: [...categoriesKey, 'detail', id],
      queryFn: ({ signal }) => categoryService.details(id, signal),
    }),
};

export function useSaveCategory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ values, id }: { values: CategoryInput; id?: string }) =>
      categoryService.save(values, id),
    onSuccess: () => client.invalidateQueries({ queryKey: categoriesKey }),
  });
}

export function useCategoryAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, action }: { ids: string[]; action: CategoryAction }) =>
      categoryService.action(ids, action),
    onSuccess: async ({ count }, { action }) => {
      await client.invalidateQueries({ queryKey: categoriesKey });
      const verb =
        action === 'delete' ? 'deleted' : action === 'activate' ? 'activated' : 'deactivated';
      toast.success(count === 1 ? 'Category ' + verb : count + ' categories ' + verb);
    },
    onError: (error) => toast.error(error.message),
  });
}
