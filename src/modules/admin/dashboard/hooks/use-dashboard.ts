import { queryOptions, useQuery } from '@tanstack/react-query';
import { getDashboardSection } from '../services/dashboard';
import type { DashboardRequest, DashboardSection } from '../types';

export function dashboardQuery<T extends DashboardSection>(section: T, request: DashboardRequest) {
  return queryOptions({
    queryKey: [
      'admin',
      'dashboard',
      request.from,
      request.to,
      request.scenario ?? 'normal',
      section,
    ],
    queryFn: ({ signal }) => getDashboardSection(section, request, signal),
  });
}

export function useDashboardSection<T extends DashboardSection>(
  section: T,
  request: DashboardRequest,
) {
  return useQuery(dashboardQuery(section, request));
}
