import { apiRequest } from '@/services/api/client';
import type { Filters, Result } from '../../customers/shared/contracts';
import type { Command } from '../schemas';

export const get = <T>(path: string, filters?: Filters) =>
  apiRequest<T>('/admin/support/' + path + (filters ? '?' + new URLSearchParams(filters) : ''));

const e = encodeURIComponent;
/** The method and path of every mutation. */
function endpoint(c: Command): ['POST' | 'PATCH', string] {
  switch (c.action) {
    case 'create':
      return ['POST', 'tickets'];
    case 'merge':
      return ['POST', 'tickets/merge'];
    case 'bulk':
      return ['POST', 'tickets/bulk'];
    case 'update':
    case 'priority':
    case 'status':
    case 'archive':
    case 'decision':
      return ['PATCH', 'tickets/' + e(c.id)];
    case 'assign':
    case 'reply':
    case 'escalate':
    case 'resolve':
    case 'reopen':
    case 'close':
      return ['POST', 'tickets/' + e(c.id) + '/' + c.action];
    case 'note':
      return ['POST', 'tickets/' + e(c.id) + '/notes'];
    case 'agent':
      return ['PATCH', 'agents/' + e(c.id)];
    case 'transfer':
      return ['POST', 'agents/' + e(c.id) + '/transfer'];
    case 'policy':
      return c.id ? ['PATCH', 'sla-policies/' + e(c.id)] : ['POST', 'sla-policies'];
    case 'escalation':
      return ['PATCH', 'escalations/' + e(c.id)];
    case 'runRules':
      return ['POST', 'escalations/run-rules'];
    case 'article':
    case 'articleStatus':
      return c.id ? ['PATCH', 'articles/' + e(c.id)] : ['POST', 'articles'];
    case 'template':
      return c.id ? ['PATCH', 'templates/' + e(c.id)] : ['POST', 'templates'];
    case 'settings':
      return ['PATCH', 'settings'];
  }
}
export function send(command: Command) {
  const [method, path] = endpoint(command);
  return apiRequest<{ id: string }>('/admin/support/' + path, {
    method,
    body: JSON.stringify(command),
  });
}
export const loadTable =
  (path: string, fixed: Filters = {}) =>
  (f: Filters) =>
    get<Result>(path, { ...f, ...fixed });
