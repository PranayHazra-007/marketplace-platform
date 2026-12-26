import { apiRequest } from '@/services/api/client';
import type { Filters, Result } from '../../customers/shared/contracts';

export const root = '/admin/roles-permissions/';
export const get = <T>(path: string, filters?: Filters) =>
  apiRequest<T>('/admin/' + path + (filters ? '?' + new URLSearchParams(filters) : ''));
export const send = <T = { id: string }>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: object) =>
  apiRequest<T>('/admin/' + path, { method, body: body && JSON.stringify(body) });

/** The data source of the shared table. */
export const source = (name: string, path: string, placeholder: string, fixed: Filters = {}) => ({
  scope: 'access',
  key: name,
  placeholder,
  load: (f: Filters) => get<Result>(path, { ...f, ...fixed }),
});
