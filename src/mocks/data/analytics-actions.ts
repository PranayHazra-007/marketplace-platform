import {
  exportRetentionDays,
  extensions,
  type ExportFormat,
} from '@/modules/admin/reports-analytics/constants';
import { defOf } from '@/modules/admin/reports-analytics/constants/reports';
import {
  exportInput,
  savedAction,
  savedInput,
  scheduleAction,
  scheduleInput,
  type ExportInput,
} from '@/modules/admin/reports-analytics/schemas';
import type {
  AnalyticsStore,
  CustomReportConfig,
  ReportExport,
  ReportParams,
  ReportResult,
  ReportRun,
  ReportSchedule,
  SavedReport,
} from '@/modules/admin/reports-analytics/types';
import { resolveRange, validRange } from '@/modules/admin/reports-analytics/utils/dates';
import { validateConfig } from '@/modules/admin/reports-analytics/utils/custom';
import { buildFile, fileNameFor } from '@/modules/admin/reports-analytics/utils/export';
import {
  persistProductBlob,
  removeProductImage,
} from '@/modules/admin/products/utils/product-media';
import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import { runCustom, runReport, validateParams } from './analytics-reports';
import { nextId, nextOccurrence, readAnalytics, saveAnalytics, utcOf } from './analytics-store';
import { executeNotification } from './notif-engine';

const actor = 'Super Admin';
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
const log = (s: AnalyticsStore, type: string, description: string, reference: string) =>
  s.activity.push({
    id: nextId(s, 'ACT'),
    at: new Date().toISOString(),
    type,
    description,
    reference,
  });

/** A saved report as a result, with the period moved to now. A preset keeps its meaning, so "last 7 days" stays the last 7 days. */
export function resultOf(r: SavedReport, period?: ReportParams['preset']): ReportResult {
  if (r.type === 'Custom' && r.config) {
    const cfg: CustomReportConfig =
      period && period !== 'custom' ? { ...r.config, preset: period } : r.config;
    return runCustom(cfg, r.name);
  }
  check(r.params, 'This saved report has no settings.');
  const p = r.params as ReportParams;
  const preset = period ?? p.preset;
  const range = preset === 'custom' ? p.range : resolveRange(preset, todayKey());
  const params: ReportParams = { ...p, preset, range };
  const problem = validateParams(params);
  check(!problem, problem ?? '');
  return runReport(r.kind, params);
}
export function saveReport(raw: unknown) {
  const c = savedInput.parse(raw);
  const s = readAnalytics();
  check(c.kind === 'custom' ? c.config : c.params, 'There is nothing to save.');
  if (c.params) check(validRange(c.params.range), 'The date range is not valid.');
  if (c.kind !== 'custom') check(defOf(c.kind), 'This report does not exist.');
  if (c.config) {
    const errors = validateConfig(c.config as CustomReportConfig, todayKey());
    check(!errors.length, errors[0]);
  }
  check(
    !s.saved.some(
      (r) => r.id !== c.id && !r.archived && r.name.toLowerCase() === c.name.toLowerCase(),
    ),
    'A saved report with this name exists. Choose another name.',
  );
  const now = new Date().toISOString();
  const existing = c.id ? s.saved.find((r) => r.id === c.id) : undefined;
  check(!c.id || existing, 'This saved report no longer exists.');
  const data = {
    name: c.name,
    description: c.description,
    kind: c.kind as SavedReport['kind'],
    type: (c.kind === 'custom' ? 'Custom' : 'Standard') as SavedReport['type'],
    dataset: c.kind === 'custom' ? c.config!.dataset : c.kind,
    params: c.params as SavedReport['params'],
    config: c.config as CustomReportConfig | null,
    updatedAt: now,
  };
  if (existing) Object.assign(existing, data);
  else
    s.saved.push({
      id: nextId(s, 'RPT'),
      favorite: false,
      archived: false,
      createdBy: actor,
      createdAt: now,
      lastRunAt: '',
      ...data,
    });
  const id = existing?.id ?? s.saved.at(-1)!.id;
  log(s, 'Saved report', (existing ? 'Updated ' : 'Saved ') + c.name, id);
  saveAnalytics(s);
  return { id };
}
export function reportAction(raw: unknown) {
  const c = savedAction.parse(raw);
  const s = readAnalytics();
  const r = s.saved.find((x) => x.id === c.id);
  check(r, 'This saved report no longer exists.');
  const now = new Date().toISOString();
  if (c.op === 'favorite' || c.op === 'unfavorite') r.favorite = c.op === 'favorite';
  else if (c.op === 'archive') {
    check(!r.archived, 'This report is already archived.');
    check(
      !s.schedules.some((x) => x.reportId === r.id && x.active),
      'An active schedule uses this report. Disable the schedule first.',
    );
    r.archived = true;
  } else if (c.op === 'restore') {
    check(r.archived, 'This report is not archived.');
    check(
      !s.saved.some(
        (x) => x.id !== r.id && !x.archived && x.name.toLowerCase() === r.name.toLowerCase(),
      ),
      'A saved report with this name exists. Rename one of them first.',
    );
    r.archived = false;
  } else if (c.op === 'touch') r.lastRunAt = now;
  else if (c.op === 'duplicate') {
    let name = r.name + ' (copy)';
    for (
      let i = 2;
      s.saved.some((x) => !x.archived && x.name.toLowerCase() === name.toLowerCase());
      i++
    )
      name = r.name + ' (copy ' + i + ')';
    s.saved.push({
      ...structuredClone(r),
      id: nextId(s, 'RPT'),
      name,
      favorite: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
      lastRunAt: '',
    });
  } else {
    check(
      !s.schedules.some((x) => x.reportId === r.id),
      'A schedule uses this report. Delete the schedule first.',
    );
    s.saved = s.saved.filter((x) => x.id !== r.id);
  }
  if (c.op !== 'touch') {
    r.updatedAt = now;
    log(
      s,
      'Saved report',
      {
        favorite: 'Marked as favorite: ',
        unfavorite: 'Removed from favorites: ',
        archive: 'Archived ',
        restore: 'Restored ',
        duplicate: 'Duplicated ',
        delete: 'Deleted ',
        touch: '',
      }[c.op] + r.name,
      r.id,
    );
  }
  saveAnalytics(s);
  return { id: c.id };
}
/* ---------- exports ---------- */
const lock = new Set<string>();
/** Makes the file, stores it and records the export. The record is saved as Generating first, so a closed page leaves a visible state. */
export async function produceExport(source: {
  name: string;
  kind: string;
  result: () => ReportResult;
  reportId: string;
  format: ExportFormat;
  paramsText: string;
  scheduleId?: string;
}): Promise<ReportExport> {
  const s0 = readAnalytics();
  const rec: ReportExport = {
    id: nextId(s0, 'EXP'),
    reportId: source.reportId,
    reportName: source.name,
    reportType: source.kind,
    format: source.format,
    records: 0,
    size: 0,
    generatedBy: source.scheduleId ? 'Schedule' : actor,
    generatedAt: new Date().toISOString(),
    status: 'Generating',
    artifact: '',
    fileName: '',
    error: '',
    params: source.paramsText,
    scheduleId: source.scheduleId ?? '',
  };
  s0.exports.push(rec);
  saveAnalytics(s0);
  let artifact = '';
  try {
    const result = source.result();
    const blob = await buildFile(result, source.format, rec.generatedBy);
    check(blob.size > 0, 'The file is empty.');
    artifact = await persistProductBlob(blob);
    Object.assign(rec, {
      records: result.records,
      size: blob.size,
      artifact,
      fileName: fileNameFor(source.name, source.format, result.params.range),
      status: 'Completed',
      params: source.paramsText || result.params.range.from + ' to ' + result.params.range.to,
    });
  } catch (e) {
    if (artifact) await removeProductImage(artifact).catch(() => undefined);
    Object.assign(rec, {
      status: 'Failed',
      error: e instanceof Error ? e.message : 'The export failed.',
      artifact: '',
    });
  }
  const s = readAnalytics();
  const at = s.exports.findIndex((x) => x.id === rec.id);
  if (at >= 0) s.exports[at] = { ...rec };
  else s.exports.push({ ...rec });
  log(
    s,
    'Export',
    rec.status === 'Completed'
      ? 'Exported ' + rec.reportName + ' as ' + rec.format
      : 'Export of ' + rec.reportName + ' failed',
    rec.id,
  );
  saveAnalytics(s);
  return rec;
}
export async function createExport(raw: unknown) {
  const c: ExportInput = exportInput.parse(raw);
  check(c.kind === 'custom' ? c.config : c.params, 'There is nothing to export.');
  if (c.params) {
    const bad = validateParams(c.params as ReportParams);
    check(!bad, bad ?? '');
  }
  const key = JSON.stringify([c.reportId, c.kind, c.format, c.params, c.config]);
  check(!lock.has(key), 'The same export is already being made.');
  lock.add(key);
  try {
    const rec = await produceExport({
      name: c.name,
      kind: c.kind,
      reportId: c.reportId,
      format: c.format as ExportFormat,
      paramsText: c.params ? c.params.range.from + ' to ' + c.params.range.to : '',
      result: () =>
        c.kind === 'custom'
          ? runCustom(c.config as CustomReportConfig, c.name)
          : runReport(c.kind, c.params as ReportParams),
    });
    return rec;
  } finally {
    lock.delete(key);
  }
}
export async function exportAction(raw: { id: string; op: 'delete' | 'retry' }) {
  const s = readAnalytics();
  const e = s.exports.find((x) => x.id === raw.id);
  check(e, 'This export no longer exists.');
  if (raw.op === 'delete') {
    check(e.status !== 'Generating', 'Wait until the file is made.');
    if (e.artifact) await removeProductImage(e.artifact).catch(() => undefined);
    s.exports = s.exports.filter((x) => x.id !== e.id);
    log(s, 'Export', 'Deleted the export of ' + e.reportName, e.id);
    saveAnalytics(s);
    return { id: e.id };
  }
  check(
    e.status === 'Failed' || e.status === 'Expired',
    'Only a failed or expired export can be made again.',
  );
  const saved = s.saved.find((x) => x.id === e.reportId);
  check(saved, 'The saved report of this export no longer exists. Export it again from its page.');
  s.exports = s.exports.filter((x) => x.id !== e.id);
  if (e.artifact) await removeProductImage(e.artifact).catch(() => undefined);
  saveAnalytics(s);
  return produceExport({
    name: e.reportName,
    kind: e.reportType,
    reportId: e.reportId,
    format: e.format,
    paramsText: '',
    result: () => resultOf(saved),
    scheduleId: e.scheduleId || undefined,
  });
}
export async function exportFile(id: string) {
  const e = readAnalytics().exports.find((x) => x.id === id);
  check(e, 'This export no longer exists.');
  check(
    e.status === 'Completed' && e.artifact,
    e.status === 'Expired'
      ? 'This export has expired. Make it again.'
      : 'There is no file for this export.',
  );
  return e;
}
/* ---------- schedules ---------- */
export function saveSchedule(raw: unknown) {
  const c = scheduleInput.parse(raw);
  const s = readAnalytics();
  const report = s.saved.find((r) => r.id === c.reportId);
  check(report && !report.archived, 'Choose a saved report that is not archived.');
  check(
    !s.schedules.some((x) => x.id !== c.id && x.name.toLowerCase() === c.name.toLowerCase()),
    'A schedule with this name exists. Choose another name.',
  );
  check(!Number.isNaN(Date.parse(utcOf(c.date, c.time, c.zone))), 'Enter a valid date and time.');
  const now = new Date().toISOString();
  const existing = c.id ? s.schedules.find((x) => x.id === c.id) : undefined;
  check(!c.id || existing, 'This schedule no longer exists.');
  const next = nextOccurrence(c.frequency, c.date, c.time, c.zone, now);
  if (c.frequency === 'One-time' && !existing) check(next, 'Choose a date and time in the future.');
  const data = {
    name: c.name,
    reportId: c.reportId,
    format: c.format,
    frequency: c.frequency,
    date: c.date,
    time: c.time,
    zone: c.zone,
    period: c.period,
    recipients: [...new Set(c.recipients)],
    active: c.active,
    nextRunAt: c.active ? next : '',
    updatedAt: now,
  };
  if (existing) Object.assign(existing, data);
  else
    s.schedules.push({
      id: nextId(s, 'SCH'),
      lastRunKey: '',
      createdAt: now,
      runs: [],
      ...data,
    } as ReportSchedule);
  const id = existing?.id ?? s.schedules.at(-1)!.id;
  log(s, 'Schedule', (existing ? 'Updated schedule ' : 'Created schedule ') + c.name, id);
  saveAnalytics(s);
  return { id };
}
/** Runs one schedule. `key` is the occurrence. A key that already ran is refused, so a run never happens twice. */
async function runSchedule(id: string, key: string, manual: boolean): Promise<ReportRun> {
  const s = readAnalytics();
  const sch = s.schedules.find((x) => x.id === id);
  check(sch, 'This schedule no longer exists.');
  check(!sch.runs.some((r) => r.key === key), 'This run already happened.');
  if (lock.has(key)) throw new Error('This run is already in progress.');
  lock.add(key);
  const report = s.saved.find((r) => r.id === sch.reportId);
  let run: ReportRun;
  try {
    if (!report) throw new Error('The saved report was deleted.');
    const exp = await produceExport({
      name: report.name,
      kind: report.kind,
      reportId: report.id,
      format: sch.format,
      paramsText: '',
      result: () => resultOf(report, sch.period),
      scheduleId: sch.id,
    });
    run = {
      id: '',
      key,
      at: new Date().toISOString(),
      status: exp.status === 'Completed' ? 'Completed' : 'Failed',
      records: exp.records,
      exportId: exp.id,
      note: exp.status === 'Completed' ? 'Exported as ' + sch.format + '.' : exp.error,
      manual,
    };
  } catch (e) {
    run = {
      id: '',
      key,
      at: new Date().toISOString(),
      status: 'Failed',
      records: 0,
      exportId: '',
      note: e instanceof Error ? e.message : 'The run failed.',
      manual,
    };
  } finally {
    lock.delete(key);
  }
  const t = readAnalytics();
  const x = t.schedules.find((q) => q.id === id);
  if (!x) return run;
  if (x.runs.some((r) => r.key === key)) return run;
  run.id = nextId(t, 'RUN');
  x.runs.unshift(run);
  x.runs = x.runs.slice(0, 50);
  if (!manual) {
    x.lastRunKey = key;
    x.nextRunAt =
      x.frequency === 'One-time'
        ? ''
        : nextOccurrence(x.frequency, x.date, x.time, x.zone, new Date().toISOString());
    if (!x.nextRunAt) x.active = false;
  }
  const saved = t.saved.find((r) => r.id === x.reportId);
  if (saved && run.status === 'Completed') saved.lastRunAt = run.at;
  log(t, 'Schedule', (manual ? 'Ran now: ' : 'Ran: ') + x.name + ' (' + run.status + ')', x.id);
  saveAnalytics(t);
  // The mock notification never decides the result of a run. The key makes a repeat harmless.
  try {
    executeNotification({
      action: 'save',
      token: 'report-' + key,
      id: '',
      confirmed: true,
      data: {
        title: 'Scheduled report ' + run.status.toLowerCase() + ': ' + x.name,
        category: 'Platform Announcements',
        purpose: 'System',
        description: '',
        priority: run.status === 'Failed' ? 'High' : 'Normal',
        tags: ['reports'],
        audience: {
          mode: 'All admin users',
          ids: [],
          segmentId: '',
          recipientType: 'Admin',
          conditions: [],
        },
        channels: ['In-App'],
        content: {
          subject: '',
          title: x.name,
          message:
            run.status === 'Completed'
              ? 'The ' +
                x.format +
                ' export of ' +
                (saved?.name ?? 'the report') +
                ' is ready in Export History.'
              : 'The scheduled report could not be made: ' + run.note,
          html: '',
          image: '',
          ctaLabel: 'Open Export History',
          ctaUrl: '/admin/reports/export-history',
          deepLink: '',
        },
        templateId: '',
      },
      delivery: { mode: 'now' },
    });
  } catch {
    /* Notifications may be turned off or limited. The report run stays valid. */
  }
  return run;
}
export async function scheduleOp(raw: unknown) {
  const c = scheduleAction.parse(raw);
  const s = readAnalytics();
  const x = s.schedules.find((q) => q.id === c.id);
  check(x, 'This schedule no longer exists.');
  if (c.op === 'run') {
    const run = await runSchedule(
      x.id,
      x.id + '@manual@' + new Date().toISOString().slice(0, 16),
      true,
    );
    return { id: x.id, run };
  }
  const now = new Date().toISOString();
  if (c.op === 'enable') {
    const next = nextOccurrence(x.frequency, x.date, x.time, x.zone, now);
    check(next, 'A one-time schedule in the past cannot be enabled. Edit its date first.');
    x.active = true;
    x.nextRunAt = next;
  } else if (c.op === 'disable' || c.op === 'cancel') {
    check(x.active, 'This schedule is already off.');
    x.active = false;
    x.nextRunAt = '';
  } else s.schedules = s.schedules.filter((q) => q.id !== x.id);
  x.updatedAt = now;
  log(
    s,
    'Schedule',
    { enable: 'Enabled ', disable: 'Disabled ', cancel: 'Cancelled ', delete: 'Deleted ', run: '' }[
      c.op
    ] + x.name,
    x.id,
  );
  saveAnalytics(s);
  return { id: x.id };
}
/** The explicit mock of a scheduler. Nothing runs while the application is closed. */
export async function processDue() {
  const now = new Date().toISOString();
  const due = readAnalytics().schedules.filter(
    (x) => x.active && x.nextRunAt && x.nextRunAt <= now,
  );
  const out: { id: string; name: string; status: string }[] = [];
  for (const x of due) {
    try {
      const r = await runSchedule(x.id, x.id + '@' + x.nextRunAt, false);
      out.push({ id: x.id, name: x.name, status: r.status });
    } catch (e) {
      out.push({
        id: x.id,
        name: x.name,
        status: 'Skipped: ' + (e instanceof Error ? e.message : 'error'),
      });
    }
  }
  return {
    ran: out.filter((o) => o.status === 'Completed' || o.status === 'Failed').length,
    results: out,
  };
}
export { extensions, exportRetentionDays };
