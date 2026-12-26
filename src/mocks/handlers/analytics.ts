import { delay, http, HttpResponse } from 'msw';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { reportKinds } from '@/modules/admin/reports-analytics/constants';
import { datasets } from '@/modules/admin/reports-analytics/constants/registry';
import { configSchema, endpoints, paramsSchema } from '@/modules/admin/reports-analytics/schemas';
import type { CustomReportConfig, ReportParams } from '@/modules/admin/reports-analytics/types';
import { validateConfig } from '@/modules/admin/reports-analytics/utils/custom';
import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  createExport,
  exportAction,
  processDue,
  reportAction,
  resultOf,
  saveReport,
  saveSchedule,
  scheduleOp,
} from '../data/analytics-actions';
import { runCustom, runReport, validateParams } from '../data/analytics-reports';
import { latency, readAnalytics, saveAnalytics } from '../data/analytics-store';

const base = env.apiBaseUrl;
async function serve(fn: () => unknown, status = 200) {
  try {
    await delay(latency);
    return HttpResponse.json((await fn()) as object, { status });
  } catch (e) {
    const message =
      e instanceof ZodError
        ? e.issues.map((i) => (i.path.length ? i.path.join('.') + ': ' : '') + i.message).join('. ')
        : e instanceof Error
          ? e.message
          : 'Invalid report request';
    return HttpResponse.json({ message }, { status: 422 });
  }
}
const query = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
function paged<T>(
  list: T[],
  q: Record<string, string>,
  text: (t: T) => string,
  sort: Record<string, (t: T) => string | number>,
) {
  const s = (q.search ?? '').toLowerCase();
  let rows = s ? list.filter((x) => text(x).toLowerCase().includes(s)) : list;
  const key = sort[q.sort ?? ''] ? q.sort : Object.keys(sort)[0];
  const dir = q.direction === 'asc' ? 1 : -1;
  rows = [...rows].sort((a, b) => {
    const x = sort[key](a);
    const y = sort[key](b);
    return (
      (typeof x === 'number' && typeof y === 'number'
        ? x - y
        : String(x).localeCompare(String(y))) * dir
    );
  });
  const size = Math.min(100, Math.max(1, Number(q.pageSize) || 15));
  const page = Math.max(1, Number(q.page) || 1);
  return {
    items: rows.slice((page - 1) * size, page * size),
    total: rows.length,
    page,
    pageSize: size,
  };
}
function reportParams(raw: unknown): ReportParams {
  const p = paramsSchema.parse(raw) as ReportParams;
  const bad = validateParams(p);
  if (bad) throw new Error(bad);
  return p;
}
export const analyticsHandlers = [
  ...reportKinds.map((kind) =>
    http.post(base + endpoints.report(kind), ({ request }) =>
      serve(async () => runReport(kind, reportParams(await request.json()))),
    ),
  ),
  http.get(base + endpoints.metrics, () =>
    serve(() =>
      datasets.map((d) => ({
        id: d.id,
        label: d.label,
        metrics: d.metrics.map((m) => ({
          id: m.id,
          label: m.label,
          description: m.description,
          formula: m.formula,
          unit: m.unit,
          required: m.required ?? [],
        })),
      })),
    ),
  ),
  http.get(base + endpoints.dimensions, () =>
    serve(() =>
      datasets.map((d) => ({
        id: d.id,
        label: d.label,
        description: d.description,
        snapshot: Boolean(d.snapshot),
        dimensions: d.dimensions,
      })),
    ),
  ),
  http.post(base + endpoints.customPreview, ({ request }) =>
    serve(async () => {
      const config = configSchema.parse(await request.json()) as CustomReportConfig;
      const errors = validateConfig(config, todayKey());
      if (errors.length) throw new Error(errors[0]);
      return runCustom({ ...config, limit: Math.min(config.limit, 25) }, 'Preview');
    }),
  ),
  http.post(base + endpoints.customRun, ({ request }) =>
    serve(async () => runCustom(configSchema.parse(await request.json()) as CustomReportConfig)),
  ),
  http.get(base + endpoints.saved, ({ request }) =>
    serve(() => {
      const q = query(request);
      const s = readAnalytics();
      const list = s.saved.filter(
        (r) =>
          (q.archived === 'true' ? r.archived : !r.archived) &&
          (!q.type || q.type === 'all' || r.type === q.type) &&
          (q.favorite !== 'true' || r.favorite),
      );
      return {
        ...paged(list, q, (r) => r.name + ' ' + r.description + ' ' + r.kind, {
          updatedAt: (r) => r.updatedAt,
          name: (r) => r.name,
          lastRunAt: (r) => r.lastRunAt,
          type: (r) => r.type,
        }),
        scheduled: Object.fromEntries(
          s.saved.map((r) => [
            r.id,
            s.schedules.filter((x) => x.reportId === r.id && x.active).length,
          ]),
        ),
      };
    }),
  ),
  http.post(base + endpoints.saved, ({ request }) =>
    serve(async () => saveReport(await request.json()), 201),
  ),
  http.get(base + endpoints.savedOne(':id'), ({ params }) =>
    serve(() => {
      const r = readAnalytics().saved.find((x) => x.id === params.id);
      if (!r) throw new Error('This saved report no longer exists.');
      return r;
    }),
  ),
  http.put(base + endpoints.savedOne(':id'), ({ request, params }) =>
    serve(async () => saveReport({ ...((await request.json()) as object), id: params.id })),
  ),
  http.post(base + endpoints.savedOne(':id'), ({ request, params }) =>
    serve(async () => reportAction({ ...((await request.json()) as object), id: params.id })),
  ),
  http.delete(base + endpoints.savedOne(':id'), ({ params }) =>
    serve(() => reportAction({ id: params.id, op: 'delete' })),
  ),
  http.post(base + endpoints.savedRun(':id'), ({ params }) =>
    serve(() => {
      const r = readAnalytics().saved.find((x) => x.id === params.id);
      if (!r) throw new Error('This saved report no longer exists.');
      const result = resultOf(r);
      reportAction({ id: r.id, op: 'touch' });
      return result;
    }),
  ),
  http.get(base + endpoints.schedules, ({ request }) =>
    serve(() => {
      const q = query(request);
      const s = readAnalytics();
      const name = new Map(s.saved.map((r) => [r.id, r.name]));
      const list = s.schedules.filter(
        (x) => !q.state || q.state === 'all' || (q.state === 'active' ? x.active : !x.active),
      );
      const page = paged(list, q, (x) => x.name + ' ' + (name.get(x.reportId) ?? ''), {
        nextRunAt: (x) => x.nextRunAt || '9',
        name: (x) => x.name,
        frequency: (x) => x.frequency,
      });
      return {
        ...page,
        due: s.schedules.filter(
          (x) => x.active && x.nextRunAt && x.nextRunAt <= new Date().toISOString(),
        ).length,
        reportNames: Object.fromEntries(name),
      };
    }),
  ),
  http.post(base + endpoints.schedules, ({ request }) =>
    serve(async () => saveSchedule(await request.json()), 201),
  ),
  http.post(base + endpoints.processDue, () => serve(() => processDue())),
  http.get(base + endpoints.scheduleOne(':id'), ({ params }) =>
    serve(() => {
      const x = readAnalytics().schedules.find((q) => q.id === params.id);
      if (!x) throw new Error('This schedule no longer exists.');
      return x;
    }),
  ),
  http.put(base + endpoints.scheduleOne(':id'), ({ request, params }) =>
    serve(async () => saveSchedule({ ...((await request.json()) as object), id: params.id })),
  ),
  http.delete(base + endpoints.scheduleOne(':id'), ({ params }) =>
    serve(() => scheduleOp({ id: params.id, op: 'delete' })),
  ),
  http.post(base + endpoints.scheduleOne(':id'), ({ request, params }) =>
    serve(async () => scheduleOp({ ...((await request.json()) as object), id: params.id })),
  ),
  http.post(base + endpoints.scheduleRun(':id'), ({ params }) =>
    serve(() => scheduleOp({ id: params.id, op: 'run' })),
  ),
  http.get(base + endpoints.exports, ({ request }) =>
    serve(() => {
      const q = query(request);
      const list = readAnalytics().exports.filter(
        (e) =>
          (!q.status || q.status === 'all' || e.status === q.status) &&
          (!q.format || q.format === 'all' || e.format === q.format),
      );
      return paged(list, q, (e) => e.reportName + ' ' + e.id + ' ' + e.reportType, {
        generatedAt: (e) => e.generatedAt,
        reportName: (e) => e.reportName,
        size: (e) => e.size,
        status: (e) => e.status,
      });
    }),
  ),
  http.post(base + endpoints.exports, ({ request }) =>
    serve(async () => createExport(await request.json()), 201),
  ),
  http.get(base + endpoints.exportOne(':id'), ({ params }) =>
    serve(() => {
      const e = readAnalytics().exports.find((x) => x.id === params.id);
      if (!e) throw new Error('This export no longer exists.');
      return e;
    }),
  ),
  http.post(base + endpoints.exportOne(':id'), ({ request, params }) =>
    serve(async () =>
      exportAction({
        ...((await request.json()) as { op: 'delete' | 'retry' }),
        id: String(params.id),
      }),
    ),
  ),
  http.delete(base + endpoints.exportOne(':id'), ({ params }) =>
    serve(() => exportAction({ id: String(params.id), op: 'delete' })),
  ),
  http.get(base + endpoints.activity, () =>
    serve(() => {
      const s = readAnalytics();
      saveAnalytics(s);
      return s.activity.slice(-8).reverse();
    }),
  ),
];
