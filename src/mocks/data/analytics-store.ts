import {
  exportRetentionDays,
  timeZone,
  type Preset,
} from '@/modules/admin/reports-analytics/constants';
import type {
  AnalyticsStore,
  ReportExport,
  ReportSchedule,
  SavedReport,
} from '@/modules/admin/reports-analytics/types';
import { resolveRange } from '@/modules/admin/reports-analytics/utils/dates';
import { todayKey } from '@/modules/admin/dashboard/utils/dates';

// shortcut: one localStorage document per module, like the others. Move to tables with a backend.
export const analyticsKey = 'commerce-admin-analytics-v1';
const seededKey = 'commerce-admin-analytics-seeded';
export const latency = 140;
const offsets: Record<string, string> = { 'Asia/Kolkata': '+05:30', UTC: 'Z' };
export const zoneOf = (z: string) => (offsets[z] ? z : timeZone);
/** The moment of a local date and time in UTC. */
export const utcOf = (date: string, time: string, zone: string) =>
  new Date(date + 'T' + time + ':00' + (offsets[zone] ?? '+05:30')).toISOString();

const standard = (
  id: string,
  name: string,
  kind: SavedReport['kind'],
  preset: Preset,
  fav: boolean,
  filters: Record<string, string> = {},
): SavedReport => {
  const range = resolveRange(preset, todayKey());
  const now = new Date().toISOString();
  return {
    id,
    name,
    description: '',
    type: 'Standard',
    kind,
    dataset: kind,
    params: { preset, range, compare: { mode: 'previous' }, grouping: 'day', filters },
    config: null,
    favorite: fav,
    archived: false,
    createdBy: 'Super Admin',
    createdAt: now,
    updatedAt: now,
    lastRunAt: '',
  };
};
export const emptyStore = (): AnalyticsStore => ({
  version: 1,
  sequence: 0,
  saved: [],
  schedules: [],
  exports: [],
  activity: [],
});
function seed(): AnalyticsStore {
  const s = emptyStore();
  s.saved = [
    standard('RPT-1001', 'Monthly sales summary', 'sales', 'thisMonth', true),
    standard('RPT-1002', 'Weekly order health', 'orders', 'last7', false),
    standard('RPT-1003', 'Payment success this quarter', 'payments', 'thisQuarter', false),
    standard('RPT-1004', 'Returns and refunds, last 30 days', 'returns-refunds', 'last30', false),
  ];
  s.sequence = 1004;
  const at = nextOccurrence(
    'Weekly',
    todayKey(),
    '09:00',
    'Asia/Kolkata',
    new Date().toISOString(),
  );
  s.schedules = [
    {
      id: 'SCH-1001',
      name: 'Weekly sales summary',
      reportId: 'RPT-1001',
      format: 'PDF',
      frequency: 'Weekly',
      date: todayKey(),
      time: '09:00',
      zone: 'Asia/Kolkata',
      period: 'last7',
      recipients: ['finance@example.test'],
      active: true,
      nextRunAt: at,
      lastRunKey: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      runs: [],
    },
  ];
  s.activity = [
    {
      id: 'ACT-1',
      at: new Date().toISOString(),
      type: 'Saved report',
      description: 'Sample saved reports were added.',
      reference: 'RPT-1001',
    },
  ];
  return s;
}
const step = (
  frequency: ReportSchedule['frequency'],
  date: string,
  time: string,
  zone: string,
  n: number,
) => {
  const base = new Date(date + 'T00:00:00Z');
  if (frequency === 'Daily') base.setUTCDate(base.getUTCDate() + n);
  else if (frequency === 'Weekly') base.setUTCDate(base.getUTCDate() + 7 * n);
  else {
    const months = frequency === 'Monthly' ? n : 3 * n;
    const day = base.getUTCDate();
    base.setUTCDate(1);
    base.setUTCMonth(base.getUTCMonth() + months);
    const last = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
    base.setUTCDate(Math.min(day, last));
  }
  return utcOf(base.toISOString().slice(0, 10), time, zone);
};
/** The first run time after `after`. A one-time schedule has one. Runs that were missed are skipped, never repeated. */
export function nextOccurrence(
  frequency: ReportSchedule['frequency'],
  date: string,
  time: string,
  zone: string,
  after: string,
) {
  if (frequency === 'One-time') {
    const at = utcOf(date, time, zone);
    return at > after ? at : '';
  }
  for (let n = 0; n < 5000; n++) {
    const at = step(frequency, date, time, zone, n);
    if (at > after) return at;
  }
  return '';
}
const expire = (s: AnalyticsStore) => {
  const cut = Date.now() - exportRetentionDays * 86_400_000;
  for (const e of s.exports) {
    if (e.status === 'Completed' && Date.parse(e.generatedAt) < cut) e.status = 'Expired';
    // A file that was being made when the page closed will not finish.
    if (
      (e.status === 'Generating' || e.status === 'Pending') &&
      Date.now() - Date.parse(e.generatedAt) > 120_000
    ) {
      e.status = 'Failed';
      e.error = 'The export was interrupted before it finished.';
    }
  }
};
export function readAnalytics(): AnalyticsStore {
  try {
    const raw = localStorage.getItem(analyticsKey);
    if (raw) {
      const s = JSON.parse(raw) as AnalyticsStore;
      if (s.version === 1) {
        expire(s);
        return s;
      }
    }
  } catch {
    /* A damaged store is replaced below. */
  }
  // The flag is saved first. If the store is later cleared on purpose, it is not filled again.
  const first = !localStorage.getItem(seededKey);
  localStorage.setItem(seededKey, '1');
  const s = first ? seed() : emptyStore();
  localStorage.setItem(analyticsKey, JSON.stringify(s));
  return s;
}
export function saveAnalytics(s: AnalyticsStore) {
  // Exports keep their metadata only. The files are in the browser media storage.
  s.exports = s.exports.slice(-300);
  s.activity = s.activity.slice(-200);
  localStorage.setItem(analyticsKey, JSON.stringify(s));
}
export const nextId = (s: AnalyticsStore, prefix: string) => prefix + '-' + ++s.sequence;
export const analyticsVersion = () => localStorage.getItem(analyticsKey) ?? '';
export type { ReportExport };
