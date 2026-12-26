import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import { root } from '../constants';
import type { ReportParams, SavedReport } from '../types';
import { resolveRange } from './dates';

/** The settings of a saved report for today. A preset such as "Last 7 days" moves with the date. */
export function paramsOfSaved(r: SavedReport): ReportParams | null {
  const p = r.params;
  if (!p) return null;
  return {
    ...p,
    range: p.preset === 'custom' ? p.range : resolveRange(p.preset, todayKey()),
  } as ReportParams;
}
/** The address that opens a saved report with its settings. */
export function pathOfSaved(r: SavedReport) {
  if (r.type === 'Custom') return root + 'custom/' + r.id;
  const p = paramsOfSaved(r);
  const sp = new URLSearchParams();
  if (p) {
    sp.set('preset', p.preset);
    if (p.preset === 'custom') {
      sp.set('from', p.range.from);
      sp.set('to', p.range.to);
    }
    sp.set('compare', p.compare.mode);
    sp.set('group', p.grouping);
    for (const [k, v] of Object.entries(p.filters)) if (v) sp.set('f.' + k, v);
  }
  sp.set('saved', r.id);
  return root + r.kind + '?' + sp;
}
export const when = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '—';
export const bytes = (n: number) =>
  n < 1024
    ? n + ' B'
    : n < 1048576
      ? (n / 1024).toFixed(1) + ' KB'
      : (n / 1048576).toFixed(1) + ' MB';
