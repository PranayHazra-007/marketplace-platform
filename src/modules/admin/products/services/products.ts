import { apiRequest } from '@/services/api/client';
import type {
  ProductAction,
  ProductFilters,
  ProductInput,
  ProductList,
  ProductSummary,
} from '../types';

const base = '/admin/products';
const path = (id: string) => base + '/' + encodeURIComponent(id);
const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });
const query = (value: object) =>
  '?' + new URLSearchParams(Object.entries(value).map(([key, item]) => [key, String(item)]));
export const productService = {
  list: (filters: ProductFilters, signal?: AbortSignal) =>
    apiRequest<ProductList>(base + query(filters), { signal }),
  summary: (signal?: AbortSignal) => apiRequest<ProductSummary>(base + '/summary', { signal }),
  approvals: (signal?: AbortSignal) => apiRequest<ProductList>(base + '/approvals', { signal }),
  detail: (id: string, signal?: AbortSignal) =>
    apiRequest<{
      product: import('../types').Product;
      history: import('../types').ApprovalEvent[];
    }>(path(id), { signal }),
  save: (input: ProductInput, id?: string) =>
    apiRequest<import('../types').Product>(
      id ? path(id) : base,
      json(id ? 'PATCH' : 'POST', input),
    ),
  action: (id: string, action: ProductAction, reason = '') =>
    apiRequest<{ count: number }>(path(id) + '/actions', json('POST', { action, reason })),
  bulk: (ids: string[], action: ProductAction, reason = '') =>
    apiRequest<{ count: number }>(base + '/bulk-actions', json('POST', { ids, action, reason })),
  duplicate: (id: string) =>
    apiRequest<import('../types').Product>(path(id) + '/duplicate', { method: 'POST' }),
  export: (filters: ProductFilters, signal?: AbortSignal) =>
    apiRequest<import('../types').Product[]>(base + '/export' + query(filters), { signal }),
  import: (rows: ProductInput[]) =>
    apiRequest<{ created: number; errors: { row: number; message: string }[] }>(
      base + '/import',
      json('POST', rows),
    ),
  validateImport: (rows: ProductInput[]) =>
    apiRequest<{ errors: { row: number; message: string }[] }>(
      base + '/import/validate',
      json('POST', rows),
    ),
};
