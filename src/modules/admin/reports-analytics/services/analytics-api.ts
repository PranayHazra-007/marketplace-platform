import { apiRequest } from '@/services/api/client';
import { resolveProductImage } from '@/modules/admin/products/utils/product-media';
import { endpoints } from '../schemas';
import type {
  CustomReportConfig,
  ReportExport,
  ReportParams,
  ReportResult,
  ReportRun,
  ReportSchedule,
  SavedReport,
} from '../types';
import type { DimensionDefinition } from '../types';
import type { ExportFormat } from '../constants';

const post = <T>(path: string, body: unknown, signal?: AbortSignal) =>
  apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body), signal });
const put = <T>(path: string, body: unknown) =>
  apiRequest<T>(path, { method: 'PUT', body: JSON.stringify(body) });
const del = <T>(path: string) => apiRequest<T>(path, { method: 'DELETE' });
const qs = (q: Record<string, string | number | boolean | undefined>) =>
  '?' +
  new URLSearchParams(
    Object.entries(q)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [k, String(v)]),
  );

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };
export type ListQuery = Record<string, string | number | boolean | undefined>;
export type Catalog = {
  id: string;
  label: string;
  description: string;
  snapshot: boolean;
  dimensions: DimensionDefinition[];
};
export type MetricCatalog = {
  id: string;
  label: string;
  metrics: {
    id: string;
    label: string;
    description: string;
    formula: string;
    unit: string;
    required: string[];
  }[];
};
export type ProcessResult = {
  ran: number;
  results: { id: string; name: string; status: string }[];
};
export type Activity = {
  id: string;
  at: string;
  type: string;
  description: string;
  reference: string;
};

export const analytics = {
  report: (kind: string, params: ReportParams, signal?: AbortSignal) =>
    post<ReportResult>(endpoints.report(kind), params, signal),
  dimensions: () => apiRequest<Catalog[]>(endpoints.dimensions),
  metrics: () => apiRequest<MetricCatalog[]>(endpoints.metrics),
  preview: (config: CustomReportConfig, signal?: AbortSignal) =>
    post<ReportResult>(endpoints.customPreview, config, signal),
  runCustom: (config: CustomReportConfig, signal?: AbortSignal) =>
    post<ReportResult>(endpoints.customRun, config, signal),
  saved: (q: ListQuery) =>
    apiRequest<Page<SavedReport> & { scheduled: Record<string, number> }>(endpoints.saved + qs(q)),
  savedOne: (id: string) => apiRequest<SavedReport>(endpoints.savedOne(id)),
  save: (body: unknown) => post<{ id: string }>(endpoints.saved, body),
  update: (id: string, body: unknown) => put<{ id: string }>(endpoints.savedOne(id), body),
  savedOp: (id: string, op: string) => post<{ id: string }>(endpoints.savedOne(id), { op }),
  savedDelete: (id: string) => del<{ id: string }>(endpoints.savedOne(id)),
  runSaved: (id: string) => post<ReportResult>(endpoints.savedRun(id), {}),
  schedules: (q: ListQuery) =>
    apiRequest<Page<ReportSchedule> & { due: number; reportNames: Record<string, string> }>(
      endpoints.schedules + qs(q),
    ),
  schedule: (id: string) => apiRequest<ReportSchedule>(endpoints.scheduleOne(id)),
  saveSchedule: (body: unknown) => post<{ id: string }>(endpoints.schedules, body),
  updateSchedule: (id: string, body: unknown) =>
    put<{ id: string }>(endpoints.scheduleOne(id), body),
  scheduleOp: (id: string, op: string) => post<{ id: string }>(endpoints.scheduleOne(id), { op }),
  scheduleDelete: (id: string) => del<{ id: string }>(endpoints.scheduleOne(id)),
  runSchedule: (id: string) => post<{ id: string; run: ReportRun }>(endpoints.scheduleRun(id), {}),
  processDue: () => post<ProcessResult>(endpoints.processDue, {}),
  exports: (q: ListQuery) => apiRequest<Page<ReportExport>>(endpoints.exports + qs(q)),
  createExport: (body: unknown) => post<ReportExport>(endpoints.exports, body),
  exportOp: (id: string, op: 'delete' | 'retry') =>
    post<ReportExport | { id: string }>(endpoints.exportOne(id), { op }),
  activity: () => apiRequest<Activity[]>(endpoints.activity),
};
/** Gives the stored file to the browser. The object address is released right after the click. */
export async function downloadExport(e: ReportExport) {
  if (e.status !== 'Completed' || !e.artifact) throw new Error('There is no file for this export.');
  const url = await resolveProductImage(e.artifact);
  if (!url) throw new Error('The stored file was not found. Make the export again.');
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = e.fileName;
    document.body.append(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}
export type { ExportFormat };
