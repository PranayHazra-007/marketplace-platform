import { apiRequest } from '@/services/api/client';
import type { DashboardRequest, DashboardResponse, DashboardSection } from '../types';

export function getDashboardSection<T extends DashboardSection>(
  section: T,
  request: DashboardRequest,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ from: request.from, to: request.to });
  if (request.scenario) params.set('scenario', request.scenario);
  return apiRequest<DashboardResponse<T>>('/admin/dashboard/' + section + '?' + params, { signal });
}
