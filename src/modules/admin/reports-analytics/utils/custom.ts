import { datasetOf, datasets } from '../constants/registry';
import type { CustomCondition, CustomReportConfig, DataRow, Predicate } from '../types';
import { resolveRange, validRange } from './dates';

export const maxDimensions = 3;
export const maxMetrics = 8;
export const operatorsFor = (kind: 'text' | 'date' | 'number'): CustomCondition['op'][] =>
  kind === 'text' ? ['eq', 'ne', 'contains', 'in'] : ['eq', 'ne', 'gt', 'lt', 'between', 'in'];
export const operatorLabels: Record<CustomCondition['op'], string> = {
  eq: 'is',
  ne: 'is not',
  contains: 'contains',
  gt: 'is more than',
  lt: 'is less than',
  between: 'is between',
  in: 'is one of',
};

/** What a configuration cannot do, in plain words. An empty list means it can run. Nothing here runs user code. */
export function validateConfig(c: CustomReportConfig, today: string): string[] {
  const out: string[] = [];
  const ds = datasetOf(c.dataset);
  if (!ds) return ['Choose a data source.'];
  if (!c.metrics.length) out.push('Choose at least one metric.');
  if (c.metrics.length > maxMetrics) out.push('Choose at most ' + maxMetrics + ' metrics.');
  if (c.dimensions.length > maxDimensions)
    out.push('Choose at most ' + maxDimensions + ' dimensions.');
  for (const m of c.metrics)
    if (!ds.metrics.some((x) => x.id === m))
      out.push('The metric "' + m + '" does not belong to ' + ds.label + '.');
  for (const d of c.dimensions)
    if (!ds.dimensions.some((x) => x.id === d))
      out.push('The dimension "' + d + '" does not belong to ' + ds.label + '.');
  if (new Set(c.dimensions).size !== c.dimensions.length) out.push('A dimension is chosen twice.');
  if (new Set(c.metrics).size !== c.metrics.length) out.push('A metric is chosen twice.');
  const first = ds.dimensions.find((d) => d.id === c.dimensions[0]);
  if (
    (c.visualization === 'pie' || c.visualization === 'donut') &&
    (c.dimensions.length !== 1 || c.metrics.length !== 1)
  )
    out.push('A pie or donut chart needs exactly one dimension and one metric.');
  if ((c.visualization === 'line' || c.visualization === 'area') && first?.kind !== 'date')
    out.push('A line or area chart needs a date as the first dimension.');
  if (c.visualization === 'bar' && c.dimensions.length < 1)
    out.push('A bar chart needs at least one dimension.');
  if (c.visualization === 'cards' && c.dimensions.length)
    out.push('Metric cards show totals, so remove the dimensions.');
  if (c.dimensions.includes('date') && ds.snapshot)
    out.push(
      'This data source is a current state. A date dimension would only show when records were created.',
    );
  for (const f of c.filters) {
    const dim = ds.dimensions.find((d) => d.id === f.field);
    if (!dim) {
      out.push('A filter uses "' + f.field + '", which is not a field of ' + ds.label + '.');
      continue;
    }
    if (!operatorsFor(dim.kind).includes(f.op))
      out.push('"' + operatorLabels[f.op] + '" cannot be used on ' + dim.label + '.');
    if (f.value.trim() === '') out.push('Enter a value for the filter on ' + dim.label + '.');
    if (
      dim.kind === 'number' &&
      ['gt', 'lt', 'between'].includes(f.op) &&
      Number.isNaN(Number(f.value))
    )
      out.push('The value for ' + dim.label + ' must be a number.');
    if (f.op === 'between') {
      if (!f.value2 || f.value2.trim() === '')
        out.push('Enter both ends of the range for ' + dim.label + '.');
      else if (dim.kind === 'number' ? Number(f.value) > Number(f.value2) : f.value > f.value2)
        out.push('The range for ' + dim.label + ' starts after it ends.');
    }
  }
  const keys = [...c.dimensions, ...c.metrics];
  if (c.sort.key && !keys.includes(c.sort.key)) out.push('Sort by a column that is in the report.');
  if (!Number.isInteger(c.limit) || c.limit < 1 || c.limit > 500)
    out.push('The row limit must be from 1 to 500.');
  const range = resolveRange(c.preset, today, { from: c.from, to: c.to });
  if (!ds.snapshot && !validRange(range)) out.push('The date range is not valid.');
  return out;
}
const num = (v: string) => Number(v);
/** A condition as a test on one record. */
export function conditionTest(f: CustomCondition, kind: 'text' | 'date' | 'number'): Predicate {
  const val = f.value.trim();
  const list = val
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const at = (r: DataRow) => r[f.field];
  const text = (r: DataRow) => String(at(r) ?? '').toLowerCase();
  const n = (r: DataRow) =>
    at(r) === null || at(r) === undefined || at(r) === ''
      ? NaN
      : kind === 'number'
        ? Number(at(r))
        : NaN;
  const s = (r: DataRow) => String(at(r) ?? '').slice(0, 10);
  switch (f.op) {
    case 'eq':
      return (r) => (kind === 'number' ? n(r) === num(val) : text(r) === val.toLowerCase());
    case 'ne':
      return (r) => (kind === 'number' ? n(r) !== num(val) : text(r) !== val.toLowerCase());
    case 'contains':
      return (r) => text(r).includes(val.toLowerCase());
    case 'in':
      return (r) =>
        list.some((x) => (kind === 'number' ? n(r) === num(x) : text(r) === x.toLowerCase()));
    case 'gt':
      return (r) => (kind === 'number' ? n(r) > num(val) : s(r) > val);
    case 'lt':
      return (r) => (kind === 'number' ? n(r) < num(val) : s(r) !== '' && s(r) < val);
    default: {
      const hi = (f.value2 ?? '').trim();
      return (r) =>
        kind === 'number' ? n(r) >= num(val) && n(r) <= num(hi) : s(r) >= val && s(r) <= hi;
    }
  }
}
export const emptyConfig = (): CustomReportConfig => ({
  dataset: datasets[0].id,
  dimensions: [],
  metrics: [],
  filters: [],
  visualization: 'table',
  grouping: 'day',
  sort: { key: '', dir: 'desc' },
  limit: 50,
  columns: [],
  preset: 'last30',
  from: '',
  to: '',
});
