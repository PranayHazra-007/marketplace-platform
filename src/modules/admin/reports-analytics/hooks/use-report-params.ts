import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { todayKey } from '@/modules/admin/dashboard/utils/dates';
import {
  comparisons,
  filterLabels,
  groupings,
  presets,
  type CompareMode,
  type FilterKey,
  type Grouping,
  type Preset,
} from '../constants';
import type { ReportParams } from '../types';
import { defaultGrouping, resolveRange, validRange } from '../utils/dates';

const preset = (v: string | null): Preset =>
  presets.some((p) => p[0] === v) ? (v as Preset) : 'last30';
const mode = (v: string | null): CompareMode =>
  comparisons.some((p) => p[0] === v) ? (v as CompareMode) : 'previous';
const group = (v: string | null): Grouping | null =>
  groupings.some((p) => p[0] === v) ? (v as Grouping) : null;

/** The settings of a report live in the address, so a report can be bookmarked, shared and reloaded as it was. */
export function readParams(sp: URLSearchParams, today = todayKey()): ReportParams {
  const p = preset(sp.get('preset'));
  const custom = { from: sp.get('from') ?? undefined, to: sp.get('to') ?? undefined };
  let range = resolveRange(p, today, custom);
  if (!validRange(range)) range = resolveRange('last30', today);
  const filters: ReportParams['filters'] = {};
  for (const k of Object.keys(filterLabels) as FilterKey[]) {
    const v = sp.get('f.' + k);
    if (v) filters[k] = v;
  }
  return {
    preset: validRange(range) && p === 'custom' && !(custom.from && custom.to) ? 'last30' : p,
    range,
    compare: {
      mode: mode(sp.get('compare')),
      from: sp.get('cfrom') ?? undefined,
      to: sp.get('cto') ?? undefined,
    },
    grouping: group(sp.get('group')) ?? defaultGrouping(range),
    filters,
  };
}
export function writeParams(p: ReportParams, base?: URLSearchParams) {
  const sp = new URLSearchParams(base);
  for (const k of [...sp.keys()])
    if (
      k === 'preset' ||
      k === 'from' ||
      k === 'to' ||
      k === 'compare' ||
      k === 'cfrom' ||
      k === 'cto' ||
      k === 'group' ||
      k.startsWith('f.')
    )
      sp.delete(k);
  sp.set('preset', p.preset);
  if (p.preset === 'custom') {
    sp.set('from', p.range.from);
    sp.set('to', p.range.to);
  }
  sp.set('compare', p.compare.mode);
  if (p.compare.mode === 'custom' && p.compare.from && p.compare.to) {
    sp.set('cfrom', p.compare.from);
    sp.set('cto', p.compare.to);
  }
  sp.set('group', p.grouping);
  for (const [k, v] of Object.entries(p.filters)) if (v) sp.set('f.' + k, v);
  return sp;
}
export function useReportParams() {
  const [sp, setSp] = useSearchParams();
  const params = useMemo(() => readParams(sp), [sp]);
  const set = useCallback(
    (patch: Partial<ReportParams>) => {
      const next = { ...params, ...patch };
      if (patch.range && !patch.preset) next.preset = 'custom';
      if (patch.preset && patch.preset !== 'custom' && !patch.range)
        next.range = resolveRange(patch.preset, todayKey());
      if ((patch.range || patch.preset) && !patch.grouping)
        next.grouping = defaultGrouping(next.range);
      setSp(writeParams(next, sp), { replace: true });
    },
    [params, sp, setSp],
  );
  const reset = useCallback(
    () =>
      setSp(new URLSearchParams(sp.get('saved') ? { saved: sp.get('saved')! } : {}), {
        replace: true,
      }),
    [sp, setSp],
  );
  const dirty = [...sp.keys()].some((k) => k !== 'saved');
  return { params, set, reset, dirty };
}
/** A value that follows another after a pause, so that typing does not send a request for each key. */
export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  const key = JSON.stringify(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms]);
  return v;
}
