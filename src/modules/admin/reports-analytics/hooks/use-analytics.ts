import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { analytics, type ListQuery } from '../services/analytics-api';
import { queryKeys } from '../schemas';
import type { CustomReportConfig, ReportParams } from '../types';

// A report is rebuilt each time it is opened, because the records of other modules may have changed.
export const useReport = (kind: string, params: ReportParams) =>
  useQuery({
    queryKey: queryKeys.report(kind, params),
    queryFn: ({ signal }) => analytics.report(kind, params, signal),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
export const useCustomResult = (config: CustomReportConfig, enabled: boolean, preview = true) =>
  useQuery({
    queryKey: [...queryKeys.custom(config), preview],
    queryFn: ({ signal }) =>
      preview ? analytics.preview(config, signal) : analytics.runCustom(config, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 0,
    retry: false,
  });
export const useCatalog = () =>
  useQuery({ queryKey: queryKeys.catalog, queryFn: analytics.dimensions, staleTime: Infinity });
export const useMetricCatalog = () =>
  useQuery({
    queryKey: [...queryKeys.catalog, 'metrics'],
    queryFn: analytics.metrics,
    staleTime: Infinity,
  });
export const useSaved = (q: ListQuery) =>
  useQuery({
    queryKey: queryKeys.saved(q),
    queryFn: () => analytics.saved(q),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
export const useSavedOne = (id: string | undefined) =>
  useQuery({
    queryKey: ['analytics', 'saved-one', id],
    queryFn: () => analytics.savedOne(id!),
    enabled: Boolean(id),
    staleTime: 0,
    retry: false,
  });
export const useSchedules = (q: ListQuery) =>
  useQuery({
    queryKey: queryKeys.schedules(q),
    queryFn: () => analytics.schedules(q),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
export const useSchedule = (id: string | undefined) =>
  useQuery({
    queryKey: ['analytics', 'schedule-one', id],
    queryFn: () => analytics.schedule(id!),
    enabled: Boolean(id),
    staleTime: 0,
    retry: false,
  });
export const useExports = (q: ListQuery) =>
  useQuery({
    queryKey: queryKeys.exports(q),
    queryFn: () => analytics.exports(q),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchInterval: (query) =>
      query.state.data?.items.some((e) => e.status === 'Generating' || e.status === 'Pending')
        ? 1500
        : false,
  });
export const useActivity = () =>
  useQuery({ queryKey: queryKeys.activity, queryFn: analytics.activity, staleTime: 0 });

/** A change to saved reports, schedules or exports. The lists are loaded again, and the failure is shown in plain words. */
export function useAction<V, R>(fn: (v: V) => Promise<R>, done?: string, onDone?: (r: R) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ['analytics', 'action'],
    mutationFn: fn,
    onSuccess: (r) => {
      if (done) toast.success(done);
      void qc.invalidateQueries({
        queryKey: queryKeys.all,
        predicate: (q) => q.queryKey[1] !== 'report' && q.queryKey[1] !== 'custom',
      });
      onDone?.(r);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
