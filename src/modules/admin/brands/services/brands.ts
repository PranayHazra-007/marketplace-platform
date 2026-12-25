import { apiRequest } from '@/services/api/client';
import type {
  Brand,
  BrandActionRequest,
  BrandActionResult,
  BrandInput,
  BrandList,
  BrandListRequest,
  BrandRecord,
  BrandSummary,
} from '../types';

const base = '/admin/brands';
const pathFor = (id: string) => base + '/' + encodeURIComponent(id);
const json = (method: string, value: unknown) => ({ method, body: JSON.stringify(value) });

export const brandService = {
  list: (request: BrandListRequest, signal?: AbortSignal) => {
    const params = new URLSearchParams(
      Object.entries(request).map(([key, value]) => [key, String(value)]),
    );
    return apiRequest<BrandList>(base + '?' + params, { signal });
  },
  summary: (signal?: AbortSignal) => apiRequest<BrandSummary>(base + '/summary', { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<Brand>(pathFor(id), { signal }),
  save: (values: BrandInput, id?: string) =>
    apiRequest<BrandRecord>(id ? pathFor(id) : base, json(id ? 'PATCH' : 'POST', values)),
  action: ({ ids, action }: BrandActionRequest) => {
    if (ids.length !== 1)
      return apiRequest<BrandActionResult>(base + '/bulk-actions', json('POST', { ids, action }));
    const path = pathFor(ids[0]);
    if (action === 'delete') return apiRequest<BrandActionResult>(path, { method: 'DELETE' });
    if (action === 'feature' || action === 'unfeature') {
      return apiRequest<BrandActionResult>(
        path + '/featured',
        json('PATCH', { featured: action === 'feature' }),
      );
    }
    return apiRequest<BrandActionResult>(
      path + '/status',
      json('PATCH', { active: action === 'activate' }),
    );
  },
};
