import { apiRequest } from '@/services/api/client';
import type {
  AttributeAction,
  AttributeGroup,
  AttributeDetails,
  AttributeFilters,
  AttributeInput,
  AttributeList,
  AttributeRecord,
  AttributeSummary,
  AttributeValue,
  CategoryConfiguration,
  EffectiveAttribute,
  Group,
  GroupInput,
  MappingUpdate,
  ValueInput,
} from '../types';

const base = '/admin/attributes',
  groups = '/admin/attribute-groups',
  values = '/admin/attribute-values',
  categories = '/admin/categories';
const key = encodeURIComponent;
const json = (method: string, value: unknown) => ({ method, body: JSON.stringify(value) });
export const attributeService = {
  list: (filters: AttributeFilters, signal?: AbortSignal) => {
    const query = new URLSearchParams(
      Object.entries(filters).map(([key, value]) => [key, String(value)]),
    );
    return apiRequest<AttributeList>(base + '?' + query, { signal });
  },
  summary: (signal?: AbortSignal) => apiRequest<AttributeSummary>(base + '/summary', { signal }),
  detail: (id: string, signal?: AbortSignal) =>
    apiRequest<AttributeDetails>(base + '/' + key(id), { signal }),
  save: (input: AttributeInput, id?: string) =>
    apiRequest<AttributeRecord>(
      id ? base + '/' + key(id) : base,
      json(id ? 'PATCH' : 'POST', input),
    ),
  duplicate: (id: string) =>
    apiRequest<AttributeRecord>(base + '/' + key(id) + '/duplicate', { method: 'POST' }),
  action: (ids: string[], action: AttributeAction) =>
    apiRequest<{ count: number }>(base + '/bulk-actions', json('POST', { ids, action })),
  groups: (signal?: AbortSignal) => apiRequest<Group[]>(groups, { signal }),
  saveGroup: (input: GroupInput, id?: string, attributeIds?: string[]) =>
    apiRequest<AttributeGroup>(
      id ? groups + '/' + key(id) : groups,
      json(id ? 'PATCH' : 'POST', { ...input, attributeIds }),
    ),
  deleteGroup: (id: string) =>
    apiRequest<{ count: number }>(groups + '/' + key(id), { method: 'DELETE' }),
  assignGroup: (id: string, ids: string[]) =>
    apiRequest<{ count: number }>(groups + '/' + key(id) + '/attributes', json('PUT', { ids })),
  values: (id: string, signal?: AbortSignal) =>
    apiRequest<AttributeValue[]>(base + '/' + key(id) + '/values', { signal }),
  addValue: (id: string, input: ValueInput) =>
    apiRequest<AttributeValue[]>(base + '/' + key(id) + '/values', json('POST', input)),
  addValues: (id: string, items: ValueInput[]) =>
    apiRequest<AttributeValue[]>(
      base + '/' + key(id) + '/values/bulk',
      json('POST', { values: items }),
    ),
  updateValue: (id: string, input: ValueInput) =>
    apiRequest<AttributeValue>(values + '/' + key(id), json('PATCH', input)),
  reorderValues: (id: string, ids: string[]) =>
    apiRequest<{ count: number }>(base + '/' + key(id) + '/values/order', json('PUT', { ids })),
  deleteValue: (id: string) =>
    apiRequest<{ count: number }>(values + '/' + key(id), { method: 'DELETE' }),
  configuration: (id: string, signal?: AbortSignal) =>
    apiRequest<CategoryConfiguration>(categories + '/' + key(id) + '/attributes', { signal }),
  effective: (id: string, signal?: AbortSignal) =>
    apiRequest<EffectiveAttribute[]>(categories + '/' + key(id) + '/effective-attributes', {
      signal,
    }),
  saveMappings: (id: string, update: MappingUpdate) =>
    apiRequest<CategoryConfiguration>(
      categories + '/' + key(id) + '/attributes',
      json('PUT', update),
    ),
};
