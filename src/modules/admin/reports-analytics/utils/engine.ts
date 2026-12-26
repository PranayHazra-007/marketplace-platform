import type { Agg, Cell, DataRow, MetricDefinition, MetricValue } from '../types';

export const safeDivide = (n: number, d: number) =>
  d === 0 || !Number.isFinite(n) || !Number.isFinite(d) ? null : n / d;
/** Percent change from the earlier value. It is unknown when the earlier value is missing or zero. */
export const growth = (current: number | null, previous: number | null) =>
  current === null || previous === null || previous === 0
    ? null
    : ((current - previous) / Math.abs(previous)) * 100;
const numeric = (v: Cell | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

export type Evaluated = {
  value: number | null;
  /** Records that carried the field of the calculation. */ used: number;
  of: number;
};
/**
 * One calculation over a set of records. A field that no record carries gives an unavailable value,
 * not zero. A division by zero is unavailable too.
 */
export function evaluate(agg: Agg, rows: DataRow[]): Evaluated {
  if (agg.kind === 'ratio') {
    const n = evaluate(agg.num, rows);
    const d = evaluate(agg.den, rows);
    const r = n.value === null || d.value === null ? null : safeDivide(n.value, d.value);
    return {
      value: r === null ? null : r * (agg.scale ?? 1),
      used: Math.min(n.used, d.used),
      of: d.of,
    };
  }
  if (agg.kind === 'sub') {
    const a = evaluate(agg.a, rows);
    const b = evaluate(agg.b, rows);
    return {
      value: a.value === null || b.value === null ? null : a.value - b.value,
      used: Math.min(a.used, b.used),
      of: a.of,
    };
  }
  const list = agg.where ? rows.filter(agg.where) : rows;
  if (agg.kind === 'count') return { value: list.length, used: list.length, of: list.length };
  if (agg.kind === 'distinct') {
    const s = new Set<Cell>();
    for (const r of list)
      if (r[agg.field] !== null && r[agg.field] !== undefined) s.add(r[agg.field]);
    return { value: s.size, used: list.length, of: list.length };
  }
  if (agg.kind === 'wavg') {
    let w = 0;
    let t = 0;
    let used = 0;
    for (const r of list) {
      const v = r[agg.field];
      const k = r[agg.weight];
      if (numeric(v) && numeric(k) && k > 0) {
        t += v * k;
        w += k;
        used++;
      }
    }
    return { value: w ? t / w : null, used, of: list.length };
  }
  let total = 0;
  let used = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const r of list) {
    const v = r[agg.field];
    if (!numeric(v)) continue;
    used++;
    total += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const value = !used
    ? null
    : agg.kind === 'sum'
      ? total
      : agg.kind === 'avg'
        ? total / used
        : agg.kind === 'min'
          ? min
          : max;
  return { value, used, of: list.length };
}
/** Fields that every metric of the definition needs, to tell the share of records that carry them. */
export function evaluateMetric(def: MetricDefinition, rows: DataRow[]) {
  const missing = (def.required ?? []).filter(
    (f) =>
      rows.length > 0 &&
      !rows.some((r) => numeric(r[f]) || (typeof r[f] === 'string' && r[f] !== '')),
  );
  if (missing.length)
    return {
      value: null as number | null,
      coverage: 0,
      note: 'Needs ' + missing.join(', ') + ', which no record in this period has.',
    };
  const e = evaluate(def.agg, rows);
  const coverage = e.of ? e.used / e.of : 1;
  const partial =
    e.value !== null && coverage < 0.999 && (def.agg.kind === 'sum' || def.agg.kind === 'avg');
  return {
    value: e.value,
    coverage,
    note:
      e.value === null
        ? 'Not enough data in this period to work this out.'
        : partial
          ? 'Based on ' + Math.round(coverage * 100) + '% of the records. The rest have no value.'
          : '',
  };
}
export function metricValue(
  def: MetricDefinition,
  current: DataRow[],
  previous: DataRow[] | null,
): MetricValue {
  const cur = evaluateMetric(def, current);
  const prev = previous ? evaluateMetric(def, previous) : null;
  return {
    id: def.id,
    label: def.label,
    description: def.description,
    formula: def.formula,
    unit: def.unit,
    value: cur.value,
    previous: prev?.value ?? null,
    change: growth(cur.value, prev?.value ?? null),
    good: def.good,
    coverage: cur.coverage,
    note: cur.note,
    decimals: def.decimals ?? (def.unit === 'currency' || def.unit === 'count' ? 0 : 1),
  };
}
export function groupBy<T>(list: T[], key: (t: T) => string | null) {
  const m = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    if (k === null) continue;
    const g = m.get(k);
    if (g) g.push(x);
    else m.set(k, [x]);
  }
  return m;
}
/** One row for each group, with the chosen metrics worked out on that group's records. */
export function aggregate(
  rows: DataRow[],
  key: (r: DataRow) => string | null,
  metrics: MetricDefinition[],
) {
  return [...groupBy(rows, key)].map(([name, group]) => {
    const out: DataRow = { name };
    for (const m of metrics) out[m.id] = evaluateMetric(m, group).value;
    out._records = group.length;
    return out;
  });
}
