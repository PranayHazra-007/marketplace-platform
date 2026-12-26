import { apiRequest } from '@/services/api/client';
import type {
  Category,
  CategoryAction,
  CategoryBulkResult,
  CategoryDetails,
  CategoryInput,
  CategoryList,
  CategoryListRequest,
  CategoryRecord,
  CategorySummary,
} from '../types';

const base = '/admin/categories';
const pathFor = (id: string) => base + '/' + encodeURIComponent(id);
const body = (method: string, value: unknown) => ({ method, body: JSON.stringify(value) });

export const categoryService = {
  list: (request: CategoryListRequest, signal?: AbortSignal) => {
    const params = new URLSearchParams(
      Object.entries(request).map(([key, value]) => [key, String(value)]),
    );
    return apiRequest<CategoryList>(base + '?' + params, { signal });
  },
  summary: (signal?: AbortSignal) => apiRequest<CategorySummary>(base + '/summary', { signal }),
  tree: (signal?: AbortSignal) => apiRequest<Category[]>(base + '/tree', { signal }),
  details: (id: string, signal?: AbortSignal) =>
    apiRequest<CategoryDetails>(pathFor(id), { signal }),
  save: (values: CategoryInput, id?: string) =>
    apiRequest<CategoryRecord>(id ? pathFor(id) : base, body(id ? 'PATCH' : 'POST', values)),
  action: (ids: string[], action: CategoryAction) => {
    if (ids.length > 1)
      return apiRequest<CategoryBulkResult>(base + '/bulk-actions', body('POST', { ids, action }));
    if (action === 'delete')
      return apiRequest<CategoryBulkResult>(pathFor(ids[0]), { method: 'DELETE' });
    return apiRequest<CategoryBulkResult>(
      pathFor(ids[0]) + '/status',
      body('PATCH', { active: action === 'activate' }),
    );
  },
};
