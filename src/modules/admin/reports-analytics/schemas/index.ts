import { z } from 'zod';
import { exportFormats, frequencies, groupings, presets, visualizations } from '../constants';
import { reportKinds } from '../constants';

const text = (min: number, max: number, what: string) =>
  z
    .string()
    .trim()
    .min(min, 'Enter ' + what + '.')
    .max(max, 'Use at most ' + max + ' characters.');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.');
const presetIds = presets.map((p) => p[0]) as [string, ...string[]];
const groupingIds = groupings.map((g) => g[0]) as [string, ...string[]];

export const paramsSchema = z.object({
  preset: z.enum(presetIds),
  range: z.object({ from: date, to: date }),
  compare: z.object({
    mode: z.enum(['previous', 'lastYear', 'custom', 'none']),
    from: date.optional(),
    to: date.optional(),
  }),
  grouping: z.enum(groupingIds),
  filters: z.record(z.string(), z.string().max(120)),
});
export const configSchema = z.object({
  dataset: z.string().min(1),
  dimensions: z.array(z.string()).max(3),
  metrics: z.array(z.string()).min(1, 'Choose at least one metric.').max(8),
  filters: z
    .array(
      z.object({
        field: z.string(),
        op: z.enum(['eq', 'ne', 'contains', 'gt', 'lt', 'between', 'in']),
        value: z.string().max(200),
        value2: z.string().max(200).optional(),
      }),
    )
    .max(10),
  visualization: z.enum(visualizations),
  grouping: z.enum(groupingIds),
  sort: z.object({ key: z.string(), dir: z.enum(['asc', 'desc']) }),
  limit: z.number().int().min(1).max(500),
  columns: z.array(z.string()),
  preset: z.enum(presetIds),
  from: z.string(),
  to: z.string(),
});
export const savedInput = z.object({
  id: z.string().default(''),
  name: text(2, 80, 'a name'),
  description: z.string().trim().max(300).default(''),
  kind: z.enum([...reportKinds, 'custom'] as [string, ...string[]]),
  params: paramsSchema.nullable(),
  config: configSchema.nullable(),
});
export const scheduleInput = z.object({
  id: z.string().default(''),
  name: text(2, 80, 'a name'),
  reportId: z.string().min(1, 'Choose a saved report.'),
  format: z.enum(exportFormats),
  frequency: z.enum(frequencies),
  date,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time such as 09:30.'),
  zone: z.enum(['Asia/Kolkata', 'UTC']),
  period: z.enum(presetIds),
  recipients: z
    .array(z.string().trim().email('Enter a valid email address.'))
    .max(10, 'Use at most 10 recipients.'),
  active: z.boolean(),
});
export const exportInput = z.object({
  reportId: z.string().default(''),
  name: text(2, 80, 'a name'),
  kind: z.enum([...reportKinds, 'custom'] as [string, ...string[]]),
  format: z.enum(exportFormats),
  params: paramsSchema.nullable(),
  config: configSchema.nullable(),
});
export const savedAction = z.object({
  id: z.string().min(1),
  op: z.enum(['favorite', 'unfavorite', 'archive', 'restore', 'duplicate', 'delete', 'touch']),
});
export const scheduleAction = z.object({
  id: z.string().min(1),
  op: z.enum(['run', 'enable', 'disable', 'cancel', 'delete']),
});
export const exportAction = z.object({ id: z.string().min(1), op: z.enum(['delete', 'retry']) });
export type SavedInput = z.infer<typeof savedInput>;
export type ScheduleInput = z.infer<typeof scheduleInput>;
export type ExportInput = z.infer<typeof exportInput>;

const api = '/admin/reports/';
/** Every endpoint of the module. The client and the mock handlers read the same table. */
export const endpoints = {
  report: (kind: string) => api + kind,
  metrics: api + 'metrics',
  dimensions: api + 'dimensions',
  customPreview: api + 'custom/preview',
  customRun: api + 'custom/run',
  saved: api + 'saved',
  savedOne: (id: string) => api + 'saved/' + id,
  savedRun: (id: string) => api + 'saved/' + id + '/run',
  schedules: api + 'schedules',
  scheduleOne: (id: string) => api + 'schedules/' + id,
  scheduleRun: (id: string) => api + 'schedules/' + id + '/run',
  processDue: api + 'schedules/process-due',
  exports: api + 'exports',
  exportOne: (id: string) => api + 'exports/' + id,
  activity: api + 'activity',
};
export const queryKeys = {
  all: ['analytics'] as const,
  report: (kind: string, params: unknown) => ['analytics', 'report', kind, params] as const,
  custom: (config: unknown) => ['analytics', 'custom', config] as const,
  saved: (q?: unknown) => ['analytics', 'saved', q ?? {}] as const,
  schedules: (q?: unknown) => ['analytics', 'schedules', q ?? {}] as const,
  exports: (q?: unknown) => ['analytics', 'exports', q ?? {}] as const,
  catalog: ['analytics', 'catalog'] as const,
  activity: ['analytics', 'activity'] as const,
};
